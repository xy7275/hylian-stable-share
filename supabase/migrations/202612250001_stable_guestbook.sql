-- Anonymous visitors keep a random capability on their own device. Only
-- its digest is stored. No device keys, author IDs or vote lists are public.
create schema stable_private;
revoke all on schema stable_private from public, anon, authenticated;

create table stable_private.notes (
  id bigint generated always as identity primary key,
  parent bigint references stable_private.notes on delete cascade,
  author bytea not null,
  request_id uuid not null,
  nickname text not null check (char_length(nickname) between 1 and 16),
  body text not null check (char_length(body) between 1 and 240),
  stamp text not null check (stamp in ('🔥','🐴','🌿','⭐','🍎','✉')),
  sent_at timestamptz not null default now(),
  unique (author, request_id)
);
create index notes_by_parent on stable_private.notes (parent, id desc);
create table stable_private.hearts (
  note bigint references stable_private.notes on delete cascade,
  visitor bytea not null,
  primary key (note, visitor)
);
create table stable_private.activity (
  visitor bytea not null,
  sent_at timestamptz not null default now(),
  is_note boolean not null
);
create index recent_activity on stable_private.activity (sent_at);

-- The only published row is a version counter. Reading a revision cannot
-- disclose which visitor changed the notebook, or their original message.
create table public.stable_book_signal (
  singleton boolean primary key default true check(singleton),
  revision bigint not null default 0
);
insert into public.stable_book_signal default values;
alter table stable_private.notes enable row level security;
alter table stable_private.hearts enable row level security;
alter table stable_private.activity enable row level security;
alter table public.stable_book_signal enable row level security;
revoke all on all tables in schema stable_private from public, anon, authenticated;
revoke all on public.stable_book_signal from public, anon, authenticated;
grant select on public.stable_book_signal to anon;
create policy read_revision on public.stable_book_signal for select to anon using (true);
alter publication supabase_realtime add table public.stable_book_signal;

-- The first item of the book at the time of paging is the upper bound.
-- New notes will not shuffle older pages while a visitor is reading.
create function stable_private.read_book(p_device uuid, p_thread bigint, p_page int, p_anchor bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
  with current_book as (
    select max(id) as head from stable_private.notes where parent is null
  ), selected as (
    select id from stable_private.notes
    where (case when p_thread is null then parent is null else parent = p_thread end)
      and (p_anchor is null or id <= p_anchor)
  ), stats as (
    select count(*) as total, max(id) as newest from selected
  ), view_page as (
    select least(greatest(0, p_page), greatest(0, (total - 1) / 3)) as page from stats
  ), visible as (
    (select id from selected order by id desc offset (select page * 3 from view_page) limit 3)
    union all select p_thread where p_thread is not null
  ), rendered as (
    select n.id, jsonb_build_object(
      'id', n.id, 'text', n.body, 'name', n.nickname, 'stamp', n.stamp,
      'time', floor(extract(epoch from n.sent_at) * 1000),
      'mine', n.author = sha256(uuid_send(p_device)),
      'likes', (select count(*) from stable_private.hearts h where h.note = n.id),
      'liked', exists(select from stable_private.hearts h where h.note = n.id and h.visitor = sha256(uuid_send(p_device))),
      'replies', (select count(*) from stable_private.notes r where r.parent = n.id)
    ) as item
    from visible v join stable_private.notes n on n.id = v.id
  )
  select jsonb_build_object(
    'revision', (select revision from public.stable_book_signal),
    'head', current_book.head, 'total', stats.total, 'page', view_page.page, 'anchor', stats.newest,
    'parent', (select item from rendered where id = p_thread),
    'items', coalesce((select jsonb_agg(item order by id desc) from rendered where id is distinct from p_thread), '[]'::jsonb)
  ) from current_book, stats, view_page
$$;

-- Serializing the brief writes on a single row keeps quotas, parent checks,
-- idempotency and revision order consistent even with concurrent tabs.
create function stable_private.change_book(
  p_device uuid, p_action text, p_id bigint, p_request uuid,
  p_name text, p_body text, p_stamp text, p_liked boolean
) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  actor bytea := sha256(uuid_send(p_device));
  target bigint;
  is_post boolean := p_action = 'post';
begin
  if p_device is null or substr(p_device::text, 15, 1) <> '4' then
    raise exception 'invalid_guest';
  end if;
  perform 1 from public.stable_book_signal for update;
  if is_post then
    select id into target from stable_private.notes where author = actor and request_id = p_request;
    if found then return target; end if;
    p_name := regexp_replace(btrim(p_name), '[[:cntrl:]]', '', 'g');
    p_body := regexp_replace(p_body, '^[[:space:]]+|[[:space:]]+$', '', 'g');
    if p_request is null or nullif(btrim(p_name), '') is null or char_length(p_name) > 16
      or nullif(p_body, '') is null or char_length(p_body) > 240 then
      raise exception 'invalid_note';
    end if;
    if p_id is not null and not exists (
      select from stable_private.notes where id = p_id and parent is null
    ) then raise exception 'missing_note'; end if;
  elsif p_action = 'heart' and p_liked is not null then
    if not exists (select from stable_private.notes where id = p_id) then
      raise exception 'missing_note';
    end if;
    if p_liked = exists(select from stable_private.hearts where note = p_id and visitor = actor) then
      return p_id;
    end if;
  elsif p_action = 'remove' then
    if not exists(select from stable_private.notes where id = p_id and author = actor) then
      raise exception 'not_owner';
    end if;
  else
    raise exception 'invalid_action';
  end if;

  delete from stable_private.activity where sent_at < now() - interval '1 minute';
  if (select count(*) from stable_private.activity) >= 240
    or (select count(*) from stable_private.activity where visitor = actor) >= 48
    or (is_post and (select count(*) from stable_private.activity where visitor = actor and is_note) >= 6)
    then raise exception 'slow_down'; end if;
  insert into stable_private.activity(visitor, is_note) values (actor, is_post);

  target := p_id;
  if is_post then
    insert into stable_private.notes(parent, author, request_id, nickname, body, stamp)
      values (p_id, actor, p_request, p_name, p_body, p_stamp) returning id into target;
  elsif p_action = 'remove' then
    delete from stable_private.notes where id = p_id and author = actor;
  elsif p_liked then
    insert into stable_private.hearts(note, visitor) values (p_id, actor);
  else
    delete from stable_private.hearts where note = p_id and visitor = actor;
  end if;
  update public.stable_book_signal set revision = revision + 1 where singleton;
  return target;
end $$;

-- Expose just the two typed operations. No direct table privileges, arbitrary
-- filters, or service-role keys are needed by the static site.
create function public.stable_book_read(
  p_device uuid, p_thread bigint default null, p_page int default 0, p_anchor bigint default null
) returns jsonb language sql stable security invoker set search_path = '' as $$
  select stable_private.read_book(p_device, p_thread, p_page, p_anchor)
$$;
create function public.stable_book_write(
  p_device uuid, p_action text, p_id bigint default null, p_request uuid default null,
  p_name text default null, p_body text default null, p_stamp text default null, p_liked boolean default null
) returns bigint language sql security invoker set search_path = '' as $$
  select stable_private.change_book(p_device, p_action, p_id, p_request, p_name, p_body, p_stamp, p_liked)
$$;

revoke execute on all functions in schema stable_private from public, anon, authenticated;
revoke execute on function public.stable_book_read, public.stable_book_write from public, anon, authenticated;
grant usage on schema stable_private to anon;
grant execute on function stable_private.read_book, stable_private.change_book to anon;
grant execute on function public.stable_book_read, public.stable_book_write to anon;
notify pgrst, 'reload schema';
