import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';

test('anonymous journal permissions, identity, paging and notifications', async () => {
  const db = new PGlite();
  try {
    await db.exec('create role anon; create role authenticated; create publication supabase_realtime;');
    await db.exec(await readFile(new URL('../supabase/migrations/202612250001_stable_guestbook.sql', import.meta.url), 'utf8'));
    await db.exec('set role anon');
    const call = async (sql, values) => (await db.query('select public.stable_book_' + sql + ' as result', values)).rows[0].result;
    const list = (key, parent = null, page = 0, anchor = null) => call('read($1,$2,$3,$4)', [key, parent, page, anchor]);
    const post = (key, body, parent = null, token = randomUUID()) =>
      call('write($1,$2,$3,$4,$5,$6,$7)', [key, 'post', parent, token, '旅人', body, '🌿']);
    const heart = (key, id, liked) => call('write($1,$2,$3,p_liked=>$4)', [key, 'heart', id, liked]);
    const remove = (key, id) => call('write($1,$2,$3)', [key, 'remove', id]);
    const a = randomUUID(), b = randomUUID(), request = randomUUID();
    await assert.rejects(db.query('select * from stable_private.notes'), /permission denied/);
    await assert.rejects(db.query('select * from stable_private.hearts'), /permission denied/);
    await assert.rejects(db.query('update public.stable_book_signal set revision = 0'), /permission denied/);
    assert.equal((await list(a)).revision, 0);
    await assert.rejects(post(a, '   \n'), /invalid_note/);
    await assert.rejects(post(a, 'x'.repeat(241)), /invalid_note/);
    const id = await post(a, '春天', null, request);
    assert.equal(await post(a, '春天', null, request), id);
    const child = await post(b, '  回信  ', id);
    await assert.rejects(post(b, 'nested', child), /missing_note/);
    await heart(b, id, true);
    await heart(b, id, true);
    const result = await list(a);
    assert.equal(result.revision, 3);
    assert(!JSON.stringify(result).includes(a));
    assert.deepEqual(Object.keys(result.items[0]).sort(),
      ['id', 'liked', 'likes', 'mine', 'name', 'replies', 'stamp', 'text', 'time']);
    assert.equal(result.items[0].likes, 1);
    assert.equal(result.items[0].liked, false);
    assert.equal(result.items[0].mine, true);
    assert.equal(result.items[0].replies, 1);
    const thread = await list(b, id);
    assert.equal(thread.parent.liked, true);
    assert.equal(thread.parent.mine, false);
    assert.equal(thread.items[0].text, '回信');
    await assert.rejects(remove(b, id), /not_owner/);
    await heart(b, id, false);
    assert.equal((await list(a)).items[0].likes, 0);
    for (let i = 0; i < 5; i++) await post(a, '信' + i);
    const first = await list(b);
    await post(b, '新的');
    assert.equal((await list(b, null, 1, first.anchor)).items[0].text, '信1');
    await assert.rejects(post(a, 'spam'), /slow_down/);
    await remove(a, id);
    assert.equal((await list(b, id)).total, 0);
    assert.equal((await list(b, id)).parent, null);
  } finally {
    await db.close();
  }
});
