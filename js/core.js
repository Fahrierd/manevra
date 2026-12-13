// Manevra core: daily seeds, RNG, storage, stats, formatting.

export const EPOCH = new Date(2026, 11, 13); // 13 Aralık 2026 = #1
const DAY = 86400000;

export function localMidnight(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
export function dayNumber(d = new Date()) {
  return Math.round((localMidnight(d) - EPOCH) / DAY) + 1;
}
export function dateOfDay(n) {
  const d = new Date(EPOCH);
  d.setDate(d.getDate() + (n - 1));
  return d;
}
export function msToNextDay() {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next - now;
}
const MONTHS = ['OCA', 'ŞUB', 'MAR', 'NİS', 'MAY', 'HAZ', 'TEM', 'AĞU', 'EYL', 'EKİ', 'KAS', 'ARA'];
export function shortDate(d) { return `${d.getDate()} ${MONTHS[d.getMonth()]}`; }

// --- RNG ---
export function hashStr(s) {
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}
export function makeRng(seed) {
  let a = typeof seed === 'number' ? seed >>> 0 : hashStr(String(seed));
  const next = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = () => next();
  r.range = (lo, hi) => lo + (hi - lo) * next();
  r.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * next());
  r.pick = (arr) => arr[Math.floor(next() * arr.length)];
  r.chance = (p) => next() < p;
  r.shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  return r;
}
export function seedFor(gameId, day) { return hashStr(`manevra:${gameId}:${day}`); }

// --- Storage ---
const KEY = 'manevra.v1';
let cache = null;
function load() {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { cache = {}; }
  cache.results ||= {};
  cache.ghosts ||= {};
  cache.settings ||= {};
  return cache;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) {
    // Quota: drop ghosts first
    cache.ghosts = {};
    try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch {}
  }
}
export const store = {
  get settings() { return load().settings; },
  setSetting(k, v) { load().settings[k] = v; save(); },
  result(gameId, day) { return load().results[`${gameId}:${day}`] || null; },
  allResults(gameId) {
    const out = [];
    const r = load().results;
    for (const k in r) if (k.startsWith(gameId + ':')) out.push({ day: +k.split(':')[1], ...r[k] });
    return out.sort((a, b) => a.day - b.day);
  },
  addAttempt(gameId, day) {
    const r = load().results;
    const k = `${gameId}:${day}`;
    r[k] ||= { attempts: 0, best: null, first: null };
    r[k].attempts++;
    save();
    return r[k];
  },
  // result: {score, better:'lower'|'higher', success, ...}
  record(gameId, day, result, mode) {
    const r = load().results;
    const k = `${gameId}:${day}`;
    r[k] ||= { attempts: 1, best: null, first: null };
    const e = r[k];
    let improved = false;
    if (!e.first) e.first = result;
    if (result.success) {
      if (!e.best || !e.best.success) { e.best = result; improved = true; }
      else {
        const lower = result.better === 'lower';
        if (lower ? result.score < e.best.score : result.score > e.best.score) { e.best = result; improved = true; }
      }
    } else if (!e.best) e.best = result;
    save();
    return { entry: e, improved };
  },
  ghost(gameId, day) { return load().ghosts[`${gameId}:${day}`] || null; },
  setGhost(gameId, day, g) {
    const gh = load().ghosts;
    // keep only last 14 days of ghosts per game
    for (const k in gh) {
      const [gid, d] = k.split(':');
      if (gid === gameId && +d < day - 14) delete gh[k];
    }
    gh[`${gameId}:${day}`] = g;
    save();
  },
};

// The "official" daily result for a game (depending on dailyMode)
export function officialResult(game, day) {
  const e = store.result(game.id, day);
  if (!e) return null;
  const r = game.dailyMode === 'first' ? e.first : e.best;
  return r || null;
}

export function streak(games) {
  const today = dayNumber();
  const played = (d) => games.some((g) => {
    const e = store.result(g.id, d);
    return e && ((e.best && !e.best.late) || (e.first && !e.first.late));
  });
  let s = 0;
  let d = played(today) ? today : today - 1;
  while (d >= 1 && played(d)) { s++; d--; }
  return s;
}

export function gameStats(game) {
  const all = store.allResults(game.id).filter((r) => r.day >= 1);
  const results = all.map((r) => (game.dailyMode === 'first' ? r.first : r.best)).filter(Boolean);
  const wins = results.filter((r) => r.success);
  let bestScore = null;
  for (const r of wins) {
    if (bestScore === null || (r.better === 'lower' ? r.score < bestScore.score : r.score > bestScore.score)) bestScore = r;
  }
  // per-game streak
  const today = dayNumber();
  let s = 0;
  let d = store.result(game.id, today) ? today : today - 1;
  while (d >= 1 && store.result(game.id, d)) { s++; d--; }
  return {
    played: results.length,
    wins: wins.length,
    attempts: all.reduce((a, r) => a + (r.attempts || 0), 0),
    best: bestScore,
    streak: s,
  };
}

// --- Formatting ---
export function fmtTime(sec, digits = 2) {
  if (sec == null || !isFinite(sec)) return '—';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  const ss = s.toFixed(digits).padStart(digits ? digits + 3 : 2, '0');
  return m > 0 ? `${m}:${ss}` : `${s.toFixed(digits)}`;
}
export function fmtCountdown(ms) {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return `${h} sa ${m} dk`;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

export function vibrate(ms = 20) {
  if (store.settings.haptics === false) return;
  try { navigator.vibrate && navigator.vibrate(ms); } catch {}
}
