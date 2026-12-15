// ROTA — daily delivery route puzzle (TSP with a river and bridges)
import { createCanvas, roundRect, FONT, DISPLAY } from '../js/canvas-kit.js';
import { createLoop } from '../js/three-kit.js';
import { makeRng, clamp, vibrate } from '../js/core.js';
import { sfx } from '../js/audio.js';

const TOWNS = ['Yeşilköy', 'Çınarlı', 'Karaağaç', 'Kumbaşı', 'Değirmendere', 'Yalıçiftlik', 'Taşköprü', 'Ilıcaköy', 'Gölyaka', 'Kocadere'];
const PRIO_K = 3;

function makeMap(seed) {
  const r = makeRng(seed);
  const town = r.pick(TOWNS);
  const ph = r.range(0, 6.28), amp = r.range(8, 16), base = r.range(42, 58);
  const riverX = (y) => base + amp * Math.sin(y * 0.045 + ph);
  const nb = r.int(2, 3);
  const bridges = [];
  const slots = nb === 2 ? [r.range(18, 38), r.range(62, 84)] : [r.range(12, 28), r.range(42, 58), r.range(72, 88)];
  for (const y of slots) bridges.push([riverX(y), y]);
  const n = r.int(8, 10);
  const pts = [];
  const side = (p) => p[0] < riverX(p[1]);
  let guard = 0;
  // depot first
  while (pts.length < n + 1 && guard++ < 5000) {
    const p = [r.range(7, 93), r.range(7, 93)];
    if (Math.abs(p[0] - riverX(p[1])) < 7) continue;
    if (pts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 11)) continue;
    pts.push(p);
  }
  const nPrio = r.pick([0, 1, 1, 2]);
  const prio = new Set();
  while (prio.size < nPrio) prio.add(r.int(1, pts.length - 1));
  // distance + path (via bridge) matrix
  const N = pts.length;
  const D = [], via = [];
  for (let i = 0; i < N; i++) {
    D.push([]); via.push([]);
    for (let j = 0; j < N; j++) {
      const a = pts[i], b = pts[j];
      if (side(a) === side(b)) { D[i].push(Math.hypot(a[0] - b[0], a[1] - b[1])); via[i].push(null); }
      else {
        let best = Infinity, bb = null;
        for (const br of bridges) {
          const d = Math.hypot(a[0] - br[0], a[1] - br[1]) + Math.hypot(b[0] - br[0], b[1] - br[1]);
          if (d < best) { best = d; bb = br; }
        }
        D[i].push(best); via[i].push(bb);
      }
    }
  }
  return { town, riverX, bridges, pts, prio, D, via, side, rng: r };
}

// Held–Karp from depot 0 visiting all 1..N-1 and returning; priority stops must be within first PRIO_K
function optimal(M) {
  const N = M.pts.length, S = N - 1;
  const FULL = (1 << S) - 1;
  const dp = new Float64Array((1 << S) * S).fill(Infinity);
  const pc = (m) => { let c = 0; while (m) { m &= m - 1; c++; } return c; };
  for (let j = 0; j < S; j++) {
    if (M.prio.has(j + 1) && 1 > PRIO_K) continue;
    dp[(1 << j) * S + j] = M.D[0][j + 1];
  }
  for (let m = 1; m <= FULL; m++) {
    const k = pc(m);
    for (let j = 0; j < S; j++) {
      const v = dp[m * S + j];
      if (!(m & (1 << j)) || v === Infinity) continue;
      for (let t = 0; t < S; t++) {
        if (m & (1 << t)) continue;
        if (M.prio.has(t + 1) && k + 1 > PRIO_K) continue;
        const nm = m | (1 << t);
        const nv = v + M.D[j + 1][t + 1];
        if (nv < dp[nm * S + t]) dp[nm * S + t] = nv;
      }
    }
  }
  let best = Infinity;
  for (let j = 0; j < S; j++) best = Math.min(best, dp[FULL * S + j] + M.D[j + 1][0]);
  return best;
}

export default {
  id: 'rota',
  name: 'Rota',
  tagline: 'Bütün paketleri dağıt, en kısa yoldan depoya dön.',
  color: '#3a9b5c',
  better: 'higher',
  dailyMode: 'first',
  cta: 'Rotayı çiz',
  isNew: true,
  icon: `<svg viewBox="0 0 64 64"><path d="M12 48 L24 20 L44 30 L52 12" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 7"/><circle cx="12" cy="48" r="6" fill="#ff6b3d"/><circle cx="24" cy="20" r="5" fill="#fff" stroke="#1b2430" stroke-width="2"/><circle cx="44" cy="30" r="5" fill="#fff" stroke="#1b2430" stroke-width="2"/><circle cx="52" cy="12" r="5" fill="#fff" stroke="#1b2430" stroke-width="2"/><path d="M36 64 C 30 50, 44 40, 36 26 S 40 6, 34 0" stroke="#7fc3ea" stroke-width="5" fill="none" opacity=".8"/></svg>`,
  keys: [['DOKUN', 'DURAK EKLE'], ['Z', 'GERİ AL']],
  howTo: [
    'Turuncu depodan çık, bütün beyaz durakları birer kez ziyaret et ve depoya dön.',
    'Duraklara sırayla dokun. Nehri sadece köprülerden geçebilirsin, rota otomatik olarak en yakın köprüyü kullanır.',
    '⚡ işaretli acil paketler ilk 3 durak içinde teslim edilmeli.',
    'Puan: en kısa mümkün rotaya göre yüzde. 100 = kusursuz.',
    'Günün ilk bitirdiğin rotası sayılır. Sonra eğlencesine tekrar deneyebilirsin.',
  ],
  scenario(seed) {
    const M = makeMap(seed);
    return { title: `${M.town} dağıtımı`, subtitle: `${M.pts.length - 1} durak · ${M.bridges.length} köprü${M.prio.size ? ` · ${M.prio.size} acil paket` : ''}` };
  },

  create(root, ctx) {
    const M = makeMap(ctx.seed);
    const OPT = optimal(M);
    const cv = createCanvas(root);
    const { g, view, canvas } = cv;
    const route = [0];
    let done = false, started = false, msg = '', msgT = 0;
    const say = (m) => { msg = m; msgT = 1.5; };
    window.__S = { route, OPT, M, tap: (i) => tap(i) };

    // decorative city blocks
    const r = makeRng(ctx.seed ^ 0x3131);
    const houses = [];
    for (let i = 0; i < 160; i++) {
      const p = [r.range(2, 98), r.range(2, 98)];
      if (Math.abs(p[0] - M.riverX(p[1])) < 6) continue;
      if (M.pts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 4.5)) continue;
      houses.push({ p, s: r.range(1.4, 2.6), c: r.pick(['#d8d1c2', '#cfc6b4', '#e2dccf', '#c9b9a0']), park: r.chance(0.12) });
    }

    // bottom buttons
    const bar = document.createElement('div');
    bar.style.cssText = 'position:absolute;z-index:5;left:50%;transform:translateX(-50%);bottom:calc(14px + var(--safe-b));display:flex;gap:10px';
    bar.innerHTML = `<button class="pill-btn dark" data-u>↶ Geri al</button><button class="pill-btn dark" data-r>Sıfırla</button>`;
    root.appendChild(bar);
    bar.querySelector('[data-u]').onclick = () => undo();
    bar.querySelector('[data-r]').onclick = () => { if (!done) { route.length = 1; } };

    let L = null;
    function computeLayout() {
      const W = view.w, H = view.h;
      const land = W > H * 1.2;
      const top = land ? 48 : 100, bottom = land ? 10 : 70;
      const s = Math.min(land ? W - 380 : W - 24, H - top - bottom);
      L = { x: (W - s) / 2, y: top + (H - top - bottom - s) / 2, s, k: s / 100 };
      bar.style.flexDirection = land ? 'column' : 'row';
      bar.style.left = land ? 'auto' : '50%';
      bar.style.right = land ? 'calc(14px + var(--safe-r))' : 'auto';
      bar.style.transform = land ? 'none' : 'translateX(-50%)';
    }
    const P = (p) => [L.x + p[0] * L.k, L.y + p[1] * L.k];

    function length() {
      let d = 0;
      for (let i = 1; i < route.length; i++) d += M.D[route[i - 1]][route[i]];
      return d;
    }

    function tap(i) {
      if (done || i === 0) return;
      if (route.includes(i)) { if (route[route.length - 1] === i) undo(); return; }
      const pos = route.length; // 1-based position of this stop
      const remainingPrio = [...M.prio].filter((p) => !route.includes(p) && p !== i).length;
      if (!M.prio.has(i) && remainingPrio > Math.max(0, PRIO_K - pos)) { say('Önce ⚡ acil paketler'); vibrate(40); sfx.beep(330); return; }
      if (!started) { started = true; ctx.attemptStarted(); }
      route.push(i);
      vibrate(10); sfx.chirp();
      if (route.length === M.pts.length) {
        route.push(0);
        done = true;
        setTimeout(finish, 700);
      }
    }
    function undo() { if (!done && route.length > 1) route.pop(); }

    function finish() {
      const len = length();
      const pct = Math.min(100, Math.round((OPT / len) * 1000) / 10);
      const score = Math.round(pct * 10) / 10;
      const sq = pct >= 99.95 ? '🟩🟩🟩🟩🟩' : pct >= 97 ? '🟩🟩🟩🟩⬛' : pct >= 93 ? '🟩🟩🟩⬛⬛' : pct >= 87 ? '🟨🟨⬛⬛⬛' : '🟥⬛⬛⬛⬛';
      ctx.finish({
        success: true,
        score,
        headline: `%${pct.toFixed(pct >= 99.95 ? 0 : 1)}`,
        title: pct >= 99.95 ? 'Kusursuz rota!' : pct >= 95 ? 'Çok iyi!' : 'Dağıtım bitti',
        subline: `${M.town} · ${(len / 10).toFixed(2)} km (en kısa ${(OPT / 10).toFixed(2)} km)`,
        details: [
          ['Senin rotan', `${(len / 10).toFixed(2)} km`],
          ['En kısa rota', `${(OPT / 10).toFixed(2)} km`],
          ['Fark', `+${((len - OPT) / 10).toFixed(2)} km`],
          ['Durak', M.pts.length - 1],
        ],
        share: `🚚 %${pct.toFixed(pct >= 99.95 ? 0 : 1)} · ${(len / 10).toFixed(2)} km\n${sq}`,
        delay: 0,
      });
    }

    const pd = (e) => {
      if (!L) return;
      const b = canvas.getBoundingClientRect();
      const x = e.clientX - b.left, y = e.clientY - b.top;
      let best = -1, bd = 26;
      M.pts.forEach((p, i) => { const [px, py] = P(p); const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) tap(best);
    };
    canvas.addEventListener('pointerdown', pd);
    const onKey = (e) => { if (e.key.toLowerCase() === 'z' || e.key === 'Backspace') undo(); };
    window.addEventListener('keydown', onKey);

    const loop = createLoop((dt) => { computeLayout(); if (msgT > 0) msgT -= dt; draw(); });

    function seg(a, b) {
      const pa = M.pts[a], pb = M.pts[b];
      const v = M.via[a][b];
      return v ? [pa, v, pb] : [pa, pb];
    }

    function draw() {
      const W = view.w, H = view.h;
      g.fillStyle = '#23303d'; g.fillRect(0, 0, W, H);
      // map
      g.save();
      roundRect(g, L.x, L.y, L.s, L.s, 16); g.clip();
      g.fillStyle = '#a9c98a'; g.fillRect(L.x, L.y, L.s, L.s);
      // streets
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = Math.max(1, L.k * 0.7);
      for (let i = 10; i < 100; i += 10) {
        g.beginPath(); g.moveTo(...P([i, 0])); g.lineTo(...P([i, 100])); g.stroke();
        g.beginPath(); g.moveTo(...P([0, i])); g.lineTo(...P([100, i])); g.stroke();
      }
      for (const h of houses) {
        const [x, y] = P(h.p);
        g.fillStyle = h.park ? '#7fb35e' : h.c;
        if (h.park) { g.beginPath(); g.arc(x, y, h.s * L.k * 1.2, 0, 7); g.fill(); }
        else g.fillRect(x - h.s * L.k / 2, y - h.s * L.k / 2, h.s * L.k, h.s * L.k);
      }
      // river
      g.strokeStyle = '#5aa7d6'; g.lineWidth = 7 * L.k; g.lineCap = 'round';
      g.beginPath();
      for (let y = -5; y <= 105; y += 2) { const [px, py] = P([M.riverX(y), y]); y < -4 ? g.moveTo(px, py) : g.lineTo(px, py); }
      g.stroke();
      g.strokeStyle = '#7fc3ea'; g.lineWidth = 4 * L.k; g.stroke();
      // bridges
      for (const b of M.bridges) {
        const [x, y] = P(b);
        g.save(); g.translate(x, y);
        g.fillStyle = '#8a8f95'; g.fillRect(-6 * L.k, -1.8 * L.k, 12 * L.k, 3.6 * L.k);
        g.fillStyle = '#5a5e64'; g.fillRect(-6 * L.k, -1.8 * L.k, 12 * L.k, 0.6 * L.k); g.fillRect(-6 * L.k, 1.2 * L.k, 12 * L.k, 0.6 * L.k);
        g.restore();
      }
      // route
      g.strokeStyle = '#ff6b3d'; g.lineWidth = Math.max(3, L.k * 1.1); g.lineJoin = 'round';
      for (let i = 1; i < route.length; i++) {
        const pts = seg(route[i - 1], route[i]).map(P);
        g.beginPath(); g.moveTo(...pts[0]); pts.slice(1).forEach((p) => g.lineTo(...p)); g.stroke();
        // arrow at midpoint of last leg
        const a = pts[pts.length - 2], b = pts[pts.length - 1];
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        g.save(); g.translate(mx, my); g.rotate(ang); g.fillStyle = '#ff6b3d';
        g.beginPath(); g.moveTo(7, 0); g.lineTo(-5, -6); g.lineTo(-5, 6); g.fill(); g.restore();
      }
      // stops
      M.pts.forEach((p, i) => {
        const [x, y] = P(p);
        const R = Math.max(11, L.k * 3.4);
        if (i === 0) {
          g.fillStyle = '#ff6b3d'; roundRect(g, x - R, y - R, R * 2, R * 2, 6); g.fill();
          g.fillStyle = '#fff'; g.font = FONT(Math.round(R * 0.7)); g.textAlign = 'center'; g.fillText('DEPO', x, y + R * 0.25);
          return;
        }
        const k = route.indexOf(i);
        g.fillStyle = k >= 0 ? '#ff6b3d' : '#fff';
        g.strokeStyle = '#14202e'; g.lineWidth = 2.5;
        g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.stroke();
        g.fillStyle = k >= 0 ? '#fff' : '#14202e'; g.font = FONT(Math.round(R * 0.95)); g.textAlign = 'center';
        g.fillText(k >= 0 ? String(k) : M.prio.has(i) ? '⚡' : '📦', x, y + R * 0.35);
        if (M.prio.has(i) && k < 0) { g.strokeStyle = '#f2c230'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, R + 4, 0, 7); g.stroke(); }
      });
      g.restore();
      // HUD
      const top = 52;
      const items = [['DURAK', `${route.length - 1 - (done ? 1 : 0)}/${M.pts.length - 1}`], ['ROTA', `${(length() / 10).toFixed(2)} km`]];
      let x = 10;
      g.textAlign = 'center';
      for (const [a, b] of items) {
        const w = a === 'ROTA' ? 92 : 66;
        g.fillStyle = 'rgba(20,32,46,.9)'; roundRect(g, x, top, w, 42, 8); g.fill();
        g.fillStyle = '#fff'; g.font = FONT(8.5); g.fillText(a, x + w / 2, top + 13);
        g.font = DISPLAY(19); g.fillText(b, x + w / 2, top + 35);
        x += w + 5;
      }
      if (M.prio.size) {
        const w = 150;
        g.fillStyle = 'rgba(242,194,48,.92)'; roundRect(g, W - w - 10, top, w, 30, 8); g.fill();
        g.fillStyle = '#14202e'; g.font = FONT(10); g.fillText(`⚡ ${M.prio.size} acil: ilk ${PRIO_K} durakta`, W - w / 2 - 10, top + 19);
      }
      if (msgT > 0) {
        g.globalAlpha = Math.min(1, msgT * 2); g.fillStyle = '#fff'; g.font = DISPLAY(28); g.textAlign = 'center';
        g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8; g.fillText(msg, W / 2, L.y + L.s / 2); g.shadowBlur = 0; g.globalAlpha = 1;
      }
    }

    return { destroy() { loop.stop(); canvas.removeEventListener('pointerdown', pd); window.removeEventListener('keydown', onKey); bar.remove(); cv.dispose(); } };
  },
};
