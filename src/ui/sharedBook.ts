/// <reference types="vite/client" />
import type { GuestbookEntry } from './guestbook';

export interface SharedEntry extends GuestbookEntry {
  id: number;
  name: string;
  likes: number;
  liked: boolean;
  replies: number;
  mine: boolean;
}

export interface BookPage {
  parent: SharedEntry | null;
  items: SharedEntry[];
  page: number;
  total: number;
  anchor: number | null;
  head: number | null;
  revision: number;
}

type Write =
  | { p_action: 'post'; p_id: number | null; p_request: string; p_body: string; p_name: string; p_stamp: string }
  | { p_action: 'heart'; p_id: number; p_liked: boolean }
  | { p_action: 'remove'; p_id: number };

// Only the deployed site uses its public project by default. Development
// builds and forks can opt in to their own database. Never use a secret key.
const hosted = location.hostname === 'xy7275.github.io' && location.pathname.startsWith('/hylian-stable-share/');
const url = import.meta.env.VITE_SUPABASE_URL || (hosted ? 'https://intemppfgkbuueoslyjd.supabase.co' : '');
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || (hosted ? 'sb_publishable_X50omvAbGQRqwAP1QkMhVQ_Z2alPOuB' : '');
export const sharedEnabled = import.meta.env.MODE !== 'single' && location.protocol !== 'file:'
  && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && key.startsWith('sb_publishable_');

let device: string | undefined;
function visitor() {
  if (device) return device;
  const storageKey = 'hylian-guest-' + new URL(url).hostname;
  try {
    const prior = localStorage.getItem(storageKey);
    if (prior && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(prior)) return device = prior;
    device = crypto.randomUUID();
    localStorage.setItem(storageKey, device);
  } catch {
    device ??= crypto.randomUUID();
  }
  return device;
}

export function explainError(error: unknown) {
  const reason = error instanceof Error ? error.message : '';
  if (reason.includes('slow_down')) return '落笔有些频繁，请稍等一分钟。';
  if (reason.includes('missing_note')) return '这条留言已被移除。';
  if (reason.includes('not_owner')) return '只能删除本机发表的留言。';
  if (reason.includes('invalid_note')) return '请检查署名和留言长度。';
  return '连接中断，草稿已保留。请重试。';
}

async function rpc<T>(operation: 'read' | 'write', args: object): Promise<T> {
  if (!sharedEnabled) throw Error('offline');
  const response = await fetch(url + '/rest/v1/rpc/stable_book_' + operation, {
    method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_device: visitor(), ...args }),
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data?.message ?? 'offline');
  return data;
}

export function readPage(thread: number | null, page: number, anchor: number | null) {
  return rpc<BookPage>('read', { p_thread: thread, p_page: page, p_anchor: anchor });
}

export function writeBook(change: Write) {
  return rpc<number>('write', change);
}

// Load the WebSocket client only while reading the shared journal. Coalesce
// bursts of votes, resync on reconnect, and poll only if live updates fail.
export function watchBook(refresh: (revision?: number) => void, status: (live: boolean) => void) {
  let stopped = false;
  let debounce = 0;
  let fallback = 0;
  let disconnect: (() => void) | undefined;
  function changed(revision?: number) {
    if (stopped) return;
    clearTimeout(debounce);
    debounce = window.setTimeout(() => refresh(revision), 150);
  }
  function live(connected: boolean) {
    if (stopped) return;
    status(connected);
    clearInterval(fallback);
    if (connected) changed();
    else fallback = window.setInterval(() => refresh(), 20000);
  }
  async function connect() {
    if (import.meta.env.MODE === 'single') return;
    const { RealtimeClient } = await import('@supabase/realtime-js');
    if (stopped) return;
    const socket = new RealtimeClient(url + '/realtime/v1', { params: { apikey: key } });
    disconnect = () => {
      void socket.removeAllChannels().finally(() => socket.disconnect()).catch(() => {});
    };
    socket.channel('journal')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'stable_book_signal' },
        event => changed(event.new.revision))
      .subscribe(state => live(state === 'SUBSCRIBED'));
  }
  void connect().catch(() => live(false));
  return () => {
    stopped = true;
    clearTimeout(debounce);
    clearInterval(fallback);
    disconnect?.();
  };
}
