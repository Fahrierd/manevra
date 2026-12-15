// FERİBOT — daily ferry loading & balance puzzle
import { createCanvas, roundRect, FONT, DISPLAY } from '../js/canvas-kit.js';
import { createLoop } from '../js/three-kit.js';
import { makeRng, clamp, vibrate } from '../js/core.js';
import { sfx } from '../js/audio.js';

const LANES = 5, LEN = 18;
const LMAX = 16;
const TYPES = {
  moto: { len: 2, w: 0.5, narrow: true, name: 'Motosiklet', emoji: '🟪', colors: ['#8a4fb8'] },
  car: { len: 4, w: 1.5, narrow: true, name: 'Otomobil', emoji: '🟦', colors: ['#2f6fb5', '#d9412b', '#e9e5dc', '#2b2f36', '#3a9b5c', '#9aa7b4'] },
  van: { len: 5, w: 2.5, narrow: true, name: 'Minibüs', emoji: '🟨', colors: ['#f2c230', '#f4f1ea'] },
  karavan: { len: 6, w: 3, narrow: false, name: 'Karavan', emoji: '⬜', colors: ['#f4f1ea'] },
  truck: { len: 8, w: 7, narrow: false, name: 'Kamyon', emoji: '🟥', colors: ['#c8372d', '#e07b28'] },
  bus: { len: 9, w: 5, narrow: false, name: 'Otobüs', emoji: '🟩', colors: ['#3a9b5c', '#1f7a7a'] },
  tanker: { len: 7, w: 9, narrow: false, name: 'Tanker', emoji: '🟫', colors: ['#cfd3d6'] },
};
const FERRIES = ['Kabatepe', 'Eceabat', 'Gökçeada', 'Bozcaada', 'Kilitbahir', 'Sirkeci', 'Harmancık', 'Avşa', 'Marmara', 'Lapseki'];
const laneOff = (i) => i - (LANES - 1) / 2;
const isNarrow = (i) => i === 0 || i === LANES - 1;

function simulateGreedy(queue, r) {
  const fill = new Array(LANES).fill(0);
  let m = 0;
  for (const v of queue) {
    const T = TYPES[v.type];
    let best = -1, bestScore = Infinity;
    for (let i = 0; i < LANES; i++) {
      if (fill[i] + T.len > LEN) continue;
      if (isNarrow(i) && !T.narrow) continue;
      const nm = m + T.w * laneOff(i);
      if (Math.abs(nm) > LMAX) continue;
      const sc = Math.abs(nm) + (r ? r() * 3 : 0) - (LEN - fill[i]) * 0.05;
      if (sc < bestScore) { bestScore = sc; best = i; }
    }
    if (best < 0) return false;
    fill[best] += T.len;
    m += T.w * laneOff(best);
  }
  return true;
}

function puzzle(seed) {
  const r = makeRng(seed);
  const ferry = r.pick(FERRIES);
  const weights = [['moto', 1], ['car', 6], ['van', 2.5], ['karavan', 1.2], ['truck', 2], ['bus', 1.2], ['tanker', 0.8]];
  const tot = weights.reduce((a, b) => a + b[1], 0);
  let queue;
  for (let attempt = 0; attempt < 60; attempt++) {
    queue = [];
    let cells = 0;
    const target = LANES * LEN * r.range(0.9, 0.97);
    while (cells < target) {
      let x = r() * tot, type = 'car';
      for (const [t, w] of weights) { if ((x -= w) < 0) { type = t; break; } }
      const T = TYPES[type];
      if (cells + T.len > LANES * LEN) break;
      queue.push({ type, color: r.pick(T.colors) });
      cells += T.len;
    }
    // must be solvable by some greedy variant
    const rr = makeRng(seed + attempt);
    let ok = simulateGreedy(queue, null);
    for (let k = 0; k < 120 && !ok; k++) ok = simulateGreedy(queue, rr);
    if (ok) break;
  }
  return { ferry, queue };
}

export default {
  id: 'feribot',
  name: 'Feribot',
  tagline: 'Araçları feribota sığdır, gemiyi yan yatırma.',
  color: '#1f7a7a',
  better: 'higher',
  dailyMode: 'first',
  cta: 'Yüklemeye başla',
  isNew: true,
  icon: `<svg viewBox="0 0 64 64"><path d="M8 40 L56 40 L50 52 L14 52 Z" fill="#fff"/><rect x="14" y="26" width="36" height="14" fill="#f4f1ea" stroke="#1b2430" stroke-width="2"/><rect x="18" y="30" width="8" height="6" fill="#2f6fb5"/><rect x="28" y="30" width="8" height="6" fill="#c8372d"/><rect x="38" y="30" width="8" height="6" fill="#f2c230"/><rect x="26" y="16" width="12" height="10" fill="#fff" stroke="#1b2430" stroke-width="2"/><path d="M4 56 Q12 52 20 56 T36 56 T52 56 T60 56" stroke="#fff" stroke-width="2.5" fill="none"/></svg>`,
  keys: [['1-5', 'ŞERİT SEÇ'], ['DOKUN', 'ŞERİDE YÜKLE']],
  howTo: [
    'Sıradaki aracı yüklemek için bir şeride dokun. Araç o şeritteki en öndeki boş yere gider.',
    'Ağır araçlar gemiyi o tarafa yatırır. Yatma göstergesi kırmızıyı geçerse gemi devrilir.',
    'Kenar şeritler dar: kamyon, otobüs, tanker ve karavan giremez.',
    'Tüm kuyruğu görebilirsin, planlayarak yükle. Hiçbir şeride sığmayan araç olursa yükleme biter.',
    'Puan: yüklenen araç oranı + denge. Günün ilk bitirdiğin denemesi sayılır, sonra eğlencesine tekrar oynayabilirsin.',
  ],
  scenario(seed) {
    const P = puzzle(seed);
    const heavy = P.queue.filter((v) => !TYPES[v.type].narrow).length;
    return { title: `${P.ferry} Feribotu`, subtitle: `${P.queue.length} araç · ${heavy} ağır vasıta · ${LANES} şerit` };
  },

  create(root, ctx) {
    const P = puzzle(ctx.seed);
    const cv = createCanvas(root);
    const { g, view, canvas } = cv;
    const lanes = Array.from({ length: LANES }, () => []); // {type,color,pos,anim}
    const fill = new Array(LANES).fill(0);
    let qi = 0, moment = 0, done = false, started = false, failed = false;
    let shake = 0, shakeLane = -1, msg = '', msgT = 0, tilt = 0;
    window.__S = { lanes, get qi() { return qi; } };
    const say = (m) => { msg = m; msgT = 1.6; };

    let layout = null;
    function computeLayout() {
      const W = view.w, H = view.h;
      const portrait = H >= W * 1.05;
      const top = 96;
      let deck;
      if (portrait) {
        const qh = 120;
        const avH = H - top - qh - 20;
        const cell = Math.min(avH / (LEN + 3), (W - 60) / (LANES * 2.3));
        const dw = cell * 2.3 * LANES, dh = cell * LEN;
        deck = { x: (W - dw) / 2, y: top + cell * 2, w: dw, h: dh, cell, lw: dw / LANES };
        layout = { portrait, deck, queue: { x: 12, y: H - qh - 8, w: W - 24, h: qh } };
      } else {
        const qw = Math.min(260, W * 0.32);
        const avW = W - qw - 40;
        const avH = H - top - 12;
        const cell = Math.min(avH / (LEN + 3), avW / (LANES * 2.3));
        const dw = cell * 2.3 * LANES, dh = cell * LEN;
        deck = { x: 20 + (avW - dw) / 2, y: top + cell * 2, w: dw, h: dh, cell, lw: dw / LANES };
        layout = { portrait, deck, queue: { x: W - qw - 12, y: top, w: qw, h: H - top - 14 } };
      }
    }

    let lastPlace = 0;
    function place(lane, fromTouch) {
      if (done) return;
      const tnow = performance.now();
      if (fromTouch && tnow - lastPlace < 350) return;
      lastPlace = tnow;
      const v = P.queue[qi];
      const T = TYPES[v.type];
      if (isNarrow(lane) && !T.narrow) { shake = 0.4; shakeLane = lane; say('Bu şerit dar'); vibrate(40); sfx.beep(330); return; }
      if (fill[lane] + T.len > LEN) { shake = 0.4; shakeLane = lane; say('Sığmıyor'); vibrate(40); sfx.beep(330); return; }
      if (!started) { started = true; ctx.attemptStarted(); }
      lanes[lane].push({ ...v, pos: fill[lane], anim: 0 });
      fill[lane] += T.len;
      moment += T.w * laneOff(lane);
      qi++;
      vibrate(12); sfx.thud();
      if (Math.abs(moment) > LMAX) { failed = true; return end(); }
      if (qi >= P.queue.length) return end();
      // can next fit anywhere?
      const n = TYPES[P.queue[qi].type];
      if (!fill.some((f, i) => f + n.len <= LEN && (!isNarrow(i) || n.narrow))) end();
    }

    function trim() {
      let t = 0;
      lanes.forEach((ln) => ln.forEach((v) => { const T = TYPES[v.type]; t += T.w * ((v.pos + T.len / 2) - LEN / 2) / (LEN / 2); }));
      return t;
    }

    function end() {
      done = true;
      const totalCells = P.queue.reduce((a, v) => a + TYPES[v.type].len, 0);
      const loadedCells = lanes.flat().reduce((a, v) => a + TYPES[v.type].len, 0);
      const loaded = lanes.flat().length;
      const tr = trim();
      const listQ = clamp(1 - Math.abs(moment) / LMAX, 0, 1);
      const trimQ = clamp(1 - Math.abs(tr) / 20, 0, 1);
      let score = Math.round(70 * (loadedCells / totalCells) + 20 * listQ + 10 * trimQ);
      if (failed) score = 0;
      // share grid: lanes as columns, 2 cells per row
      const rows = [];
      for (let rI = 0; rI < LEN / 2; rI++) {
        let line = '';
        for (let l = 0; l < LANES; l++) {
          const c = rI * 2 + 0.5;
          const v = lanes[l].find((x) => c >= x.pos && c < x.pos + TYPES[x.type].len);
          line += v ? TYPES[v.type].emoji : '⬛';
        }
        rows.push(line);
      }
      setTimeout(() => ctx.finish({
        success: !failed,
        score,
        headline: failed ? 'Devrildi' : `${score} puan`,
        title: failed ? 'Gemi yattı!' : loaded === P.queue.length ? 'Hepsi bindi!' : 'Kapılar kapandı',
        subline: `${P.ferry} Feribotu · ${loaded}/${P.queue.length} araç`,
        details: [
          ['Yüklenen araç', `${loaded}/${P.queue.length}`],
          ['Doluluk', `${Math.round((loadedCells / (LANES * LEN)) * 100)}%`],
          ['Yan denge', `${moment >= 0 ? 'sancak' : 'iskele'} ${Math.abs(moment).toFixed(1)}`],
          ['Baş-kıç dengesi', tr.toFixed(1)],
        ],
        share: `⛴️ ${failed ? 'DEVRİLDİ 💥' : `${score}/100`} · ${loaded}/${P.queue.length} araç\n${rows.join('\n')}`,
        delay: 300,
      }), failed ? 900 : 500);
      if (failed) { say('GEMİ YATTI!'); sfx.crash(); } else sfx.horn();
    }

    // input
    const pd = (e) => {
      if (!layout) return;
      const b = canvas.getBoundingClientRect();
      const x = e.clientX - b.left, y = e.clientY - b.top;
      const d = layout.deck;
      if (x > d.x - 10 && x < d.x + d.w + 10 && y > d.y - d.cell * 2 && y < d.y + d.h + d.cell * 2) {
        place(clamp(Math.floor((x - d.x) / d.lw), 0, LANES - 1), true);
      }
    };
    canvas.addEventListener('pointerdown', pd);
    const onKey = (e) => { const n = +e.key; if (n >= 1 && n <= LANES) place(n - 1); };
    window.addEventListener('keydown', onKey);

    const loop = createLoop((dt) => {
      computeLayout();
      const targetTilt = clamp(moment / LMAX, -1.2, 1.2) * 0.08;
      tilt += (targetTilt - tilt) * Math.min(1, dt * 3);
      if (shake > 0) shake -= dt;
      if (msgT > 0) msgT -= dt;
      lanes.forEach((ln) => ln.forEach((v) => { v.anim = Math.min(1, v.anim + dt * 2.2); }));
      draw();
    });

    function drawVehicle(x, y, w, h, v, alpha = 1) {
      const T = TYPES[v.type];
      g.globalAlpha = alpha;
      g.fillStyle = 'rgba(0,0,0,.25)'; roundRect(g, x + 2, y + 3, w, h, w * 0.25); g.fill();
      g.fillStyle = v.color; roundRect(g, x, y, w, h, w * 0.25); g.fill();
      g.fillStyle = 'rgba(30,40,55,.75)';
      if (v.type === 'truck' || v.type === 'tanker') {
        roundRect(g, x + w * 0.12, y + h * 0.04, w * 0.76, h * 0.18, 3); g.fill();
        g.fillStyle = v.type === 'tanker' ? '#aab2b8' : 'rgba(255,255,255,.18)';
        roundRect(g, x + w * 0.08, y + h * 0.27, w * 0.84, h * 0.7, 4); g.fill();
      } else if (v.type === 'bus') {
        for (let i = 0; i < 6; i++) g.fillRect(x + w * 0.15, y + h * (0.08 + i * 0.15), w * 0.7, h * 0.08);
      } else if (v.type === 'moto') {
        g.fillRect(x + w * 0.4, y + h * 0.1, w * 0.2, h * 0.8);
      } else {
        roundRect(g, x + w * 0.15, y + h * 0.14, w * 0.7, h * 0.18, 3); g.fill();
        roundRect(g, x + w * 0.15, y + h * 0.62, w * 0.7, h * 0.14, 3); g.fill();
      }
      g.globalAlpha = 1;
      void T;
    }

    function draw() {
      const W = view.w, H = view.h;
      const L = layout, d = L.deck;
      // water
      g.fillStyle = '#2f7fb4'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2;
      const t = performance.now() / 1000;
      for (let y = 0; y < H; y += 26) { g.beginPath(); for (let x = 0; x <= W; x += 20) g.lineTo(x, y + Math.sin(x * 0.03 + t + y) * 3); g.stroke(); }
      // ship (rotated by tilt)
      const cx = d.x + d.w / 2, cy = d.y + d.h / 2;
      g.save();
      g.translate(cx, cy); g.rotate(tilt); g.translate(-cx, -cy);
      // hull
      g.fillStyle = 'rgba(0,0,0,.25)';
      hull(d, 6); g.fill();
      g.fillStyle = '#f4f1ea'; hull(d, 0); g.fill();
      g.fillStyle = '#c8372d'; g.fillRect(d.x - d.lw * 0.35, d.y + d.h * 0.5, 4, d.h * 0.45); g.fillRect(d.x + d.w + d.lw * 0.35 - 4, d.y + d.h * 0.5, 4, d.h * 0.45);
      // deck
      g.fillStyle = '#5a5e64'; g.fillRect(d.x, d.y, d.w, d.h);
      for (let i = 0; i < LANES; i++) {
        const lx = d.x + i * d.lw;
        if (isNarrow(i)) { g.fillStyle = 'rgba(242,194,48,.12)'; g.fillRect(lx, d.y, d.lw, d.h); }
        if (i) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.setLineDash([8, 8]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(lx, d.y); g.lineTo(lx, d.y + d.h); g.stroke(); g.setLineDash([]); }
        if (shake > 0 && shakeLane === i) { g.fillStyle = `rgba(229,72,77,${shake})`; g.fillRect(lx, d.y, d.lw, d.h); }
      }
      // bow label
      g.fillStyle = '#23303d'; g.font = FONT(10); g.textAlign = 'center';
      g.fillText('BAŞ', cx, d.y - d.cell * 0.9);
      // stern ramp
      g.fillStyle = '#8a8f95'; g.fillRect(d.x + d.lw * 0.5, d.y + d.h, d.w - d.lw, d.cell * 1.4);
      g.fillStyle = '#fff'; g.font = FONT(9);
      for (let i = 0; i < LANES; i++) g.fillText(String(i + 1), d.x + d.lw * (i + 0.5), d.y + d.h + d.cell * 1.0);
      // vehicles
      lanes.forEach((ln, i) => ln.forEach((v) => {
        const T = TYPES[v.type];
        const w = d.lw * (v.type === 'moto' ? 0.4 : 0.78);
        const x = d.x + d.lw * i + (d.lw - w) / 2;
        const yEnd = d.y + v.pos * d.cell + 2;
        const yStart = d.y + d.h + d.cell * 2;
        const e = 1 - (1 - v.anim) ** 3;
        drawVehicle(x, yStart + (yEnd - yStart) * e, w, T.len * d.cell - 4, v);
      }));
      // preview of next placement on hover lanes (ghost in each lane where it fits)
      if (!done && qi < P.queue.length) {
        const v = P.queue[qi], T = TYPES[v.type];
        for (let i = 0; i < LANES; i++) {
          if (fill[i] + T.len > LEN || (isNarrow(i) && !T.narrow)) continue;
          const w = d.lw * (v.type === 'moto' ? 0.4 : 0.78);
          g.strokeStyle = 'rgba(255,255,255,.55)'; g.setLineDash([4, 4]); g.lineWidth = 1.5;
          roundRect(g, d.x + d.lw * i + (d.lw - w) / 2, d.y + fill[i] * d.cell + 2, w, T.len * d.cell - 4, w * 0.25); g.stroke();
          g.setLineDash([]);
        }
      }
      g.restore();

      // list gauge
      gauge(W, d);
      queuePanel(L.queue);
      if (msgT > 0) {
        g.globalAlpha = Math.min(1, msgT * 2); g.fillStyle = '#fff'; g.font = DISPLAY(30); g.textAlign = 'center';
        g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8; g.fillText(msg, cx, d.y + d.h * 0.45); g.shadowBlur = 0; g.globalAlpha = 1;
      }
    }

    function hull(d, off) {
      const x0 = d.x - d.lw * 0.35, x1 = d.x + d.w + d.lw * 0.35;
      const y0 = d.y - d.cell * 2.2, y1 = d.y + d.h + d.cell * 0.4;
      g.beginPath();
      g.moveTo(x0 + off, y1 + off);
      g.lineTo(x0 + off, y0 + d.cell * 2 + off);
      g.quadraticCurveTo(x0 + off, y0 + off, (x0 + x1) / 2 + off, y0 - d.cell * 0.6 + off);
      g.quadraticCurveTo(x1 + off, y0 + off, x1 + off, y0 + d.cell * 2 + off);
      g.lineTo(x1 + off, y1 + off);
      g.closePath();
    }

    function gauge(W, d) {
      const top = 52;
      const w = Math.min(260, W - 24), x = (W - w) / 2;
      g.fillStyle = 'rgba(20,32,46,.88)'; roundRect(g, x, top, w, 34, 10); g.fill();
      const ix = x + 14, iw = w - 28, iy = top + 20;
      const zones = [[1, '#e5484d'], [9 / LMAX, '#f2b134'], [4 / LMAX, '#3fb56b']];
      for (const [f, c] of zones) { g.fillStyle = c; g.fillRect(ix + iw / 2 - (iw / 2) * f, iy - 3, iw * f, 6); }
      const mx = ix + iw / 2 + clamp(moment / LMAX, -1.05, 1.05) * (iw / 2);
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(mx, iy - 5); g.lineTo(mx - 6, iy - 14); g.lineTo(mx + 6, iy - 14); g.fill();
      g.font = FONT(8.5); g.textAlign = 'left'; g.fillText('İSKELE', ix, top + 11);
      g.textAlign = 'right'; g.fillText('SANCAK', ix + iw, top + 11);
      g.textAlign = 'center'; g.fillText('YATMA', ix + iw / 2, top + 11);
      void d;
    }

    function queuePanel(q) {
      g.fillStyle = 'rgba(20,32,46,.88)'; roundRect(g, q.x, q.y, q.w, q.h, 14); g.fill();
      g.fillStyle = '#fff'; g.font = FONT(10); g.textAlign = 'left';
      g.fillText(`KUYRUK · ${Math.max(0, P.queue.length - qi)} araç`, q.x + 12, q.y + 18);
      if (qi >= P.queue.length) return;
      const v = P.queue[qi], T = TYPES[v.type];
      // big "next" card
      const portrait = layout.portrait;
      const cardW = portrait ? 120 : q.w - 24, cardH = portrait ? q.h - 34 : 92;
      g.fillStyle = 'rgba(255,255,255,.08)'; roundRect(g, q.x + 12, q.y + 26, cardW, cardH, 10); g.fill();
      const vs = Math.min(cardH - 20, 66) / 9;
      if (portrait) drawVehicleSide(q.x + 20, q.y + 30, v, vs);
      else drawVehicleSide(q.x + 22, q.y + 34, v, vs);
      g.fillStyle = '#fff'; g.font = FONT(12); g.textAlign = 'left';
      g.fillText('SIRADAKİ', q.x + (portrait ? 20 : 22), q.y + 26 + cardH - (portrait ? 26 : 22));
      g.font = FONT(11, 600); g.fillStyle = '#cfd9e4';
      g.fillText(`${T.name} · ${T.len} m · ${T.w} t${T.narrow ? '' : ' · geniş'}`, q.x + (portrait ? 20 : 22), q.y + 26 + cardH - (portrait ? 10 : 7));
      // upcoming list
      const rest = P.queue.slice(qi + 1);
      if (portrait) {
        let x = q.x + 12 + cardW + 10;
        for (const u of rest) {
          const U = TYPES[u.type];
          const w = U.len * 5 + 4;
          if (x + w > q.x + q.w - 8) { g.fillStyle = '#cfd9e4'; g.fillText('…', x, q.y + 70); break; }
          g.fillStyle = u.color; roundRect(g, x, q.y + 60, w, 16, 4); g.fill();
          if (!U.narrow) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, q.y + 80, w, 3); }
          x += w + 5;
        }
      } else {
        let y = q.y + 26 + cardH + 12;
        let x = q.x + 12;
        for (const u of rest) {
          const U = TYPES[u.type];
          const w = U.len * 7 + 4;
          if (x + w > q.x + q.w - 10) { x = q.x + 12; y += 24; }
          if (y > q.y + q.h - 20) { g.fillStyle = '#cfd9e4'; g.fillText('…', x, y + 12); break; }
          g.fillStyle = u.color; roundRect(g, x, y, w, 16, 4); g.fill();
          if (!U.narrow) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y + 18, w, 3); }
          x += w + 5;
        }
      }
    }

    function drawVehicleSide(x, y, v, s) {
      const T = TYPES[v.type];
      const len = T.len * s * 1.4, hgt = v.type === 'moto' ? 4 * s : v.type === 'car' ? 4.5 * s : 7 * s;
      g.fillStyle = v.color; roundRect(g, x, y + 9 * s - hgt, len, hgt * 0.75, 4); g.fill();
      if (v.type === 'car' || v.type === 'van') { roundRect(g, x + len * 0.2, y + 9 * s - hgt - hgt * 0.1, len * 0.55, hgt * 0.4, 4); g.fill(); }
      g.fillStyle = '#1b2430';
      for (const wx of [x + len * 0.18, x + len * 0.82]) { g.beginPath(); g.arc(wx, y + 9 * s - hgt * 0.25, Math.max(3, s * 1.1), 0, 7); g.fill(); }
    }

    return { destroy() { loop.stop(); canvas.removeEventListener('pointerdown', pd); window.removeEventListener('keydown', onKey); cv.dispose(); } };
  },
};
