// Online scoreboard (Supabase REST) with an offline queue.
import { ONLINE } from './config.js';
import { store } from './core.js';

const QKEY = 'manevra.queue';
// publishable keys go only in the apikey header; legacy JWT keys also as Bearer
const headers = (extra = {}) => ({ apikey: ONLINE.key, ...(ONLINE.key.startsWith('eyJ') ? { Authorization: `Bearer ${ONLINE.key}` } : {}), ...extra });
export const online = () => !!(ONLINE.url && ONLINE.key);

export function deviceId() {
  let id = store.settings.device;
  if (!id) {
    id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    store.setSetting('device', id);
  }
  return id;
}
export const getName = () => store.settings.name || '';
export function setName(n) {
  n = String(n || '').replace(/[<>"'`]/g, '').trim().slice(0, 16);
  store.setSetting('name', n);
  flush();
  return n;
}

function queue() { try { return JSON.parse(localStorage.getItem(QKEY)) || []; } catch { return []; } }
function saveQueue(q) { try { localStorage.setItem(QKEY, JSON.stringify(q.slice(-60))); } catch {} }

// Called when a game's official daily result changes.
export function submit(game, day, result) {
  if (!day || !result || !result.success || result.late) return;
  const q = queue().filter((x) => !(x.game === game.id && x.day === day)); // keep only the newest per game/day
  q.push({ game: game.id, day, score: result.score, headline: String(result.headline).slice(0, 30), better: game.better });
  saveQueue(q);
  flush();
}

let flushing = false;
export async function flush() {
  if (!online() || flushing || !getName() || !navigator.onLine) return;
  const q = queue();
  if (!q.length) return;
  flushing = true;
  const left = [];
  for (const item of q) {
    try {
      const res = await fetch(`${ONLINE.url}/rest/v1/scores`, {
        method: 'POST',
        headers: headers({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify({ game: item.game, day: item.day, score: item.score, headline: item.headline, name: getName(), device: deviceId() }),
      });
      if (!res.ok && res.status >= 500) left.push(item);
    } catch { left.push(item); }
  }
  saveQueue(left);
  flushing = false;
}
window.addEventListener('online', () => flush());

// Returns [{name, score, headline, me}] best per device, sorted.
export async function board(game, day) {
  if (!online()) throw new Error('offline-config');
  const order = game.better === 'lower' ? 'asc' : 'desc';
  const url = `${ONLINE.url}/rest/v1/scores?game=eq.${encodeURIComponent(game.id)}&day=eq.${day}&select=name,score,headline,device&order=score.${order}&limit=500`;
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) throw new Error('http ' + res.status);
  const rows = await res.json();
  const seen = new Set(), out = [];
  const me = deviceId();
  for (const r of rows) {
    if (seen.has(r.device)) continue;
    seen.add(r.device);
    out.push({ name: String(r.name || '?').slice(0, 16), score: r.score, headline: String(r.headline || r.score).slice(0, 30), me: r.device === me });
  }
  return out;
}

export function pendingCount() { return queue().length; }
