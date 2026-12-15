// VİNÇ — daily container crane puzzle (side view, swinging load)
import { createCanvas, roundRect, FONT, DISPLAY } from '../js/canvas-kit.js';
import { createLoop } from '../js/three-kit.js';
import { createControls } from '../js/controls.js';
import { makeRng, clamp, fmtTime, vibrate } from '../js/core.js';
import { sfx, loop } from '../js/audio.js';

const HB = 30;          // boom height
const CW = 6, CH = 2.6; // container size
const SH = 0.45;        // spreader height
const DECK = 2;
const COLS = 7;
const colX = (i) => 9 + i * 6.6;
const SHIPS = ['MV Anadolu Yıldızı', 'MV Ege Rüzgarı', 'MV Karadeniz', 'MV Toros', 'MV Marmara Işığı', 'MV Akdeniz Kraliçesi', 'MV Kızılırmak', 'MV Boğaziçi'];
const CCOL = ['#c8372d', '#2f6fb5', '#e8a21a', '#3a9b5c', '#7b4fb0', '#e07b28', '#8a96a3', '#1f7a7a'];

function layout(seed) {
  const r = makeRng(seed);
  const ship = r.pick(SHIPS);
  const stacks = Array.from({ length: COLS }, () => r.int(0, 3));
  const wind = r.pick([0, 0.15, 0.3, 0.45, 0.6]) * (r.chance(0.5) ? 1 : -1);
  const gust = r.range(0, 0.35);
  // 3 tasks: target columns (distinct), stack heights must be < 4
  const cols = r.shuffle([...Array(COLS).keys()]).slice(0, 3);
  // make one target sit behind a tall neighbour for spice
  const tasks = cols.map((c) => ({ col: c, color: r.pick(CCOL) }));
  for (const t of tasks) stacks[t.col] = Math.min(stacks[t.col], 2);
  const others = stacks.map((n) => Array.from({ length: n }, () => r.pick(CCOL)));
  const night = r.chance(0.25);
  return { ship, stacks, others, wind, gust, tasks, night };
}

export default {
  id: 'vinc',
  name: 'Vinç',
  tagline: 'Sallanan konteyneri gemide doğru yere indir. Salınımı yönet.',
  color: '#e07b28',
  better: 'lower',
  dailyMode: 'best',
  cta: 'Vinci çalıştır',
  isNew: true,
  icon: `<svg viewBox="0 0 64 64"><rect x="8" y="10" width="50" height="5" fill="#1b2430"/><rect x="10" y="15" width="4" height="40" fill="#1b2430"/><rect x="34" y="8" width="9" height="9" fill="#fff"/><path d="M36 17 L33 34 M41 17 L44 34" stroke="#1b2430" stroke-width="1.6"/><rect x="29" y="34" width="19" height="3" fill="#f2c230"/><rect x="29" y="37" width="19" height="9" fill="#fff"/><path d="M33 37 V46 M37 37 V46 M41 37 V46 M45 37 V46" stroke="#e07b28" stroke-width="1.2"/><path d="M4 56 H60" stroke="#1b2430" stroke-width="4"/></svg>`,
  keys: [['← →', 'ARABA'], ['W S ↑ ↓', 'HALAT'], ['SPACE', 'KİLİT'], ['F', 'YENİDEN']],
  howTo: [
    'Rıhtımdaki konteyneri al, gemide yanıp sönen yere bırak. Günde 3 konteyner.',
    'Sol oklar vinç arabasını, sağdaki YUKARI/AŞAĞI halatı oynatır. Araba hızlanıp yavaşlayınca yük sallanır.',
    'Konteynerin üstüne in, KİLİT ile tut. Hedefe oturtunca tekrar KİLİT ile bırak.',
    'Çarpma ve sert iniş +5 sn, hedeften kayma (her 10 cm) +1 sn. Rüzgar yükü iter.',
    'İstediğin kadar dene, en iyi süren sayılır.',
  ],
  scenario(seed) {
    const L = layout(seed);
    const w = Math.abs(L.wind) < 0.05 ? 'rüzgarsız' : `rüzgar ${L.wind > 0 ? 'denizden' : 'karadan'} ${Math.round(Math.abs(L.wind) * 40)} km/s`;
    return { title: L.ship, subtitle: `3 konteyner · ${w}${L.night ? ' · gece vardiyası' : ''}` };
  },

  create(root, ctx) {
    const L = layout(ctx.seed);
    const cv = createCanvas(root);
    const { g, view } = cv;
    const rnd = makeRng(ctx.seed ^ 0x99);

    // static boxes: {x0,x1,y0,y1,color,kind}
    const statics = [];
    L.others.forEach((stack, i) => stack.forEach((col, k) => statics.push({ x0: colX(i) - CW / 2, x1: colX(i) + CW / 2, y0: DECK + k * CH, y1: DECK + (k + 1) * CH, color: col, kind: 'c' })));
    statics.push({ x0: 59, x1: 66, y0: DECK, y1: DECK + 14, color: '#f4f1ea', kind: 'bridge' });
    // floors
    const floors = [{ x0: -60, x1: 1, y: 0 }, { x0: 1, x1: 4, y: -1.5 }, { x0: 4, x1: 66, y: DECK }];
    // quay containers on chassis
    const quayX = [-20, -13, -6];
    const quay = L.tasks.map((t, i) => ({ x0: quayX[i] - CW / 2, x1: quayX[i] + CW / 2, y0: 1.2, y1: 1.2 + CH, color: t.color, kind: 'q', task: i }));
    statics.push({ x0: -60, x1: -27, y0: 0, y1: 1.2, kind: 'none' });

    const S = {
      tx: -13, tv: 0, l: 12, ld: 0, px: -13, py: HB - 12, vx: 0, vy: 0, th: 0,
      att: null, task: 0, t: 0, started: false, done: false, support: null, restT: 0,
      bumps: 0, hard: 0, offs: [], msg: '', msgT: 0, rest: false, cd: 0, slack: 0,
    };
    window.__S = S;
    window.__V = { S, L, target: () => target(), lock: () => toggleLock() };
    const motor = loop('motor');

    const ctl = createControls(root, {
      steer: 'arrows',
      buttons: [
        { id: 'lock', label: 'KİLİT', key: ' e', hold: false, color: '#e07b28', big: true, onPress: () => toggleLock() },
        { id: 'down', label: '▼', sub: 'AŞAĞI', key: 's arrowdown', color: '#2d3f54' },
        { id: 'up', label: '▲', sub: 'YUKARI', key: 'w arrowup', color: '#2d3f54' },
      ],
    });
    const onKey = (e) => { if (e.key.toLowerCase() === 'f') ctx.restart(); };
    window.addEventListener('keydown', onKey);
    const say = (m) => { S.msg = m; S.msgT = 1.3; };

    const hangH = () => SH + (S.att ? CH : 0);
    const bob = () => [S.px, S.py]; // spreader top (rope attachment)
    function hangRect() { return { x0: S.px - CW / 2, x1: S.px + CW / 2, y0: S.py - hangH(), y1: S.py }; }

    function target() {
      if (S.task >= L.tasks.length) return null;
      const c = L.tasks[S.task].col;
      const h = statics.filter((s) => s.kind === 'c' && Math.abs((s.x0 + s.x1) / 2 - colX(c)) < 1).length;
      return { x: colX(c), y: DECK + h * CH, col: c };
    }

    function toggleLock() {
      if (S.done) return;
      const px = S.px;
      if (!S.att) {
        if (!S.rest) { say('Önce konteynerin üstüne in'); return; }
        const q = quay.find((c) => c.task === S.task && Math.abs((c.x0 + c.x1) / 2 - px) < 0.6 && S.support === c);
        if (!q) {
          const any = quay.find((c) => S.support === c);
          say(any && any.task !== S.task ? 'Sıradaki konteyner bu değil' : any ? 'Kilit oturmadı, ortala' : 'Önce konteynerin üstüne in');
          sfx.beep(330);
          return;
        }
        // twist-locks pull the spreader onto the container's corner castings
        S.px = (q.x0 + q.x1) / 2; S.vx = 0;
        S.att = q; quay.splice(quay.indexOf(q), 1);
        say('KİLİTLENDİ'); vibrate(20); sfx.clank();
        if (!S.started) { S.started = true; ctx.attemptStarted(); }
      } else {
        const tg = target();
        const r = hangRect();
        if (!S.rest) { say('Önce yere oturt'); return; }
        if (!tg || Math.abs(px - tg.x) > 0.8 || Math.abs(r.y0 - tg.y) > 0.15) { say('Hedef burası değil'); sfx.beep(330); return; }
        const off = Math.abs(px - tg.x);
        S.offs.push(off);
        statics.push({ x0: px - CW / 2, x1: px + CW / 2, y0: r.y0, y1: r.y0 + CH, color: S.att.color, kind: 'c', placed: true });
        S.att = null; S.task++;
        vibrate([15, 30, 15]); sfx.clank();
        say(off < 0.1 ? 'MÜKEMMEL!' : off < 0.3 ? 'GÜZEL' : `${Math.round(off * 100)} cm kaydı`);
        if (S.task >= L.tasks.length) finish();
      }
    }

    const loopH = createLoop((dt) => {
      ctl.update(dt);
      const u = ctl.steer;
      const hoist = (ctl.held.up ? -1 : 0) + (ctl.held.down ? 1 : 0);
      if (!S.started && (u || hoist)) { S.started = true; ctx.attemptStarted(); }
      if (S.started && !S.done) S.t += dt;
      const N = 10, h = dt / N;
      for (let i = 0; i < N; i++) step(h, u, hoist);
      if (S.msgT > 0) S.msgT -= dt;
      S.cd = Math.max(0, S.cd - dt);
      motor.set({ level: Math.min(1, Math.abs(S.tv) / 3.2 + Math.abs(S.ld) / 2.2), pitch: Math.min(1, Math.abs(S.ld) / 2.2) });
      draw();
    });

    // Position-based rope physics: the load is a box on an inextensible rope that can go slack.
    function step(h, u, hoist) {
      // trolley with limited acceleration
      const vt = u * 3.2;
      S.tv += clamp(vt - S.tv, -1.6 * h, 1.6 * h);
      S.tx = clamp(S.tx + S.tv * h, -26, 56);
      if (S.tx <= -26 || S.tx >= 56) S.tv = 0;
      // hoist (winch)
      // load-sensing creep: lowering slows down automatically in the last 2.5 m above a surface
      let want = hoist * 2.2;
      if (hoist > 0) {
        const r0 = hangRect();
        let top = -50;
        for (const b of [...statics, ...quay]) if (b.kind !== 'none' && r0.x1 > b.x0 && r0.x0 < b.x1 && b.y1 <= r0.y0 + 0.05) top = Math.max(top, b.y1);
        for (const f of floors) if (r0.x1 > f.x0 && r0.x0 < f.x1) top = Math.max(top, f.y);
        const gap = r0.y0 - top;
        want = Math.min(want, clamp(0.35 + gap * 0.6, 0.35, 2.2));
      }
      S.ld += clamp(want - S.ld, -6 * h, 6 * h);
      const d0 = Math.hypot(S.px - S.tx, S.py - HB);
      S.l = clamp(S.l + S.ld * h, 2.5, HB + 1);
      if (S.ld > 0 && S.l > d0 + 0.35) S.l = d0 + 0.35; // don't pile up slack rope
      // wind (gusty)
      const wa = (L.wind + L.gust * Math.sin(S.t * 0.7 + 1) * Math.sin(S.t * 0.23)) * (S.att ? 1 : 0.4);
      // integrate
      const ox = S.px, oy = S.py;
      S.vx += wa * h; S.vy -= 9.81 * h;
      S.vx *= 1 - 0.05 * h; S.vy *= 1 - 0.02 * h;
      S.px += S.vx * h; S.py += S.vy * h;
      // rope constraint (taut only)
      const dx = S.px - S.tx, dy = S.py - HB, d = Math.hypot(dx, dy);
      S.slack = Math.max(0, S.l - d);
      if (d > S.l) { S.px = S.tx + (dx / d) * S.l; S.py = HB + (dy / d) * S.l; }
      // collisions
      const preVx = (S.px - ox) / h, preVy = (S.py - oy) / h;
      let bottom = null, side = false;
      for (let it = 0; it < 2; it++) {
        const r = hangRect();
        const boxes = [...statics.filter((b) => b.kind !== 'none'), ...quay];
        for (const f of floors) boxes.push({ x0: f.x0, x1: f.x1, y0: -50, y1: f.y, kind: 'floor' });
        for (const b of boxes) {
          if (!(r.x1 > b.x0 && r.x0 < b.x1 && r.y0 < b.y1 && r.y1 > b.y0)) continue;
          const up = b.y1 - r.y0;
          const left = r.x1 - b.x0, right = b.x1 - r.x0;
          const px = Math.min(left, right);
          if (up <= px + 0.05) { S.py += up; bottom = b; }
          else { S.px += left < right ? -left : right; side = true; }
          r.x0 = S.px - CW / 2; r.x1 = S.px + CW / 2; r.y0 = S.py - hangH(); r.y1 = S.py;
        }
      }
      // velocities from positions (Verlet)
      S.vx = (S.px - ox) / h; S.vy = (S.py - oy) / h;
      if (bottom) {
        if (preVy < -1.1 && S.cd <= 0) { S.hard++; S.cd = 1; say('SERT İNİŞ +5'); vibrate(60); sfx.bump(0.8); }
        else if (preVy < -0.35 && S.restT <= 0) sfx.thud();
        S.vy = Math.max(0, S.vy);
        S.vx *= Math.exp(-12 * h); // friction
        S.restT = 0.12; S.support = bottom;
      } else S.restT -= h;
      if (side) {
        if (Math.abs(preVx) > 0.6 && S.cd <= 0) { S.bumps++; S.cd = 1; say('ÇARPTI +5'); vibrate(70); sfx.bump(1); }
        S.vx *= -0.15;
      }
      S.rest = S.restT > 0;
      if (!S.rest) S.support = null;
      S.th = Math.atan2(S.px - S.tx, HB - S.py);
    }

    function finish() {
      S.done = true;
      const offPen = S.offs.reduce((a, o) => a + o * 10, 0);
      const pen = S.bumps * 5 + S.hard * 5 + offPen;
      const total = S.t + pen;
      const avgOff = S.offs.reduce((a, b) => a + b, 0) / S.offs.length;
      ctx.finish({
        success: true,
        score: +total.toFixed(2),
        headline: fmtTime(total, 1),
        title: 'Yükleme tamam!',
        subline: `${L.ship} · ortalama kayma ${Math.round(avgOff * 100)} cm`,
        details: [
          ['Süre', fmtTime(S.t, 1)],
          ['Çarpma', `${S.bumps} (+${S.bumps * 5} sn)`],
          ['Sert iniş', `${S.hard} (+${S.hard * 5} sn)`],
          ['Kayma cezası', `+${offPen.toFixed(1)} sn`],
          ['Toplam', fmtTime(total, 1)],
        ],
        share: `🏗️ ${fmtTime(total, 1)}\n${S.offs.map((o) => (o < 0.1 ? '🟩' : o < 0.35 ? '🟨' : '🟥')).join('')}${S.bumps + S.hard ? ` 💥${S.bumps + S.hard}` : ''}`,
        delay: 900,
      });
    }

    // ---------- draw ----------
    function draw() {
      const W = view.w, H = view.h;
      const portrait = H > W;
      const top = 100, bottom = portrait ? H - 262 : H - 6;
      const sc = Math.min((bottom - top) / 40, W / 36);
      const worldW = W / sc;
      const camX = worldW >= 100 ? 9 : clamp(S.tx + 6, -32 + worldW / 2, 68 - worldW / 2);
      const X = (x) => W / 2 + (x - camX) * sc;
      const Y = (y) => bottom - (y + 4) * sc;
      const night = L.night;
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, night ? '#0e1b2e' : '#8cc7ea'); sky.addColorStop(1, night ? '#28406a' : '#e3f1f7');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      // city skyline
      g.fillStyle = night ? '#1a2840' : '#b5c9d6';
      for (let i = -40; i < 80; i += 5) { const hh = 6 + ((i * 7919) % 13); g.fillRect(X(i), Y(hh), 4.4 * sc, (hh + 6) * sc); }
      // sea
      g.fillStyle = night ? '#0d2a45' : '#2f7fb4';
      g.fillRect(X(1), Y(-0.3), W, H);
      g.fillStyle = '#7d8287'; g.fillRect(0, Y(-4), W, H);
      // quay
      g.fillStyle = '#7d8287'; g.fillRect(X(-80), Y(0), X(1) - X(-80), H);
      g.fillStyle = '#f2c230'; g.fillRect(X(-80), Y(0) - 2, X(1) - X(-80), 3);
      // ship hull
      g.fillStyle = '#2b3c55';
      g.beginPath(); g.moveTo(X(3), Y(DECK)); g.lineTo(X(67), Y(DECK)); g.lineTo(X(64), Y(-5)); g.lineTo(X(6), Y(-5)); g.closePath(); g.fill();
      g.fillStyle = '#b8372d'; g.fillRect(X(5), Y(-1), X(65) - X(5), 1.2 * sc);
      g.fillStyle = '#fff'; g.font = FONT(Math.max(9, sc * 1.1)); g.textAlign = 'left';
      g.fillText(L.ship.replace('MV ', '').toUpperCase(), X(8), Y(0.4));
      // crane legs & boom
      g.fillStyle = '#d9412b';
      g.fillRect(X(-28), Y(HB + 2), 1.2 * sc, (HB + 2) * sc);
      g.fillRect(X(-6), Y(HB + 2), 1.2 * sc, (HB + 2) * sc);
      g.fillRect(X(-34), Y(HB + 2.6), X(60) - X(-34), 1.6 * sc);
      g.strokeStyle = '#d9412b'; g.lineWidth = Math.max(1, sc * 0.25);
      g.beginPath();
      for (let x = -34; x < 60; x += 4) { g.moveTo(X(x), Y(HB + 1)); g.lineTo(X(x + 2), Y(HB + 2.6)); g.lineTo(X(x + 4), Y(HB + 1)); }
      g.stroke();
      g.fillStyle = '#f4f1ea'; g.fillRect(X(-24), Y(HB + 6), 10 * sc, 3.4 * sc);
      // statics
      for (const s of [...statics, ...quay]) {
        if (s.kind === 'none') continue;
        if (s.kind === 'bridge') {
          g.fillStyle = s.color; g.fillRect(X(s.x0), Y(s.y1), (s.x1 - s.x0) * sc, (s.y1 - s.y0) * sc);
          g.fillStyle = '#2a3440';
          for (let yy = s.y0 + 3; yy < s.y1 - 1; yy += 2.6) g.fillRect(X(s.x0 + 0.8), Y(yy + 1), (s.x1 - s.x0 - 1.6) * sc, 0.9 * sc);
          continue;
        }
        drawContainer(X(s.x0), Y(s.y1), sc, s.color, s.placed);
        if (s.kind === 'q') {
          g.fillStyle = '#2b2f36'; g.fillRect(X(s.x0 - 0.3), Y(1.2), (CW + 0.6) * sc, 0.5 * sc);
          for (const wx of [s.x0 + 0.8, s.x1 - 0.8]) { g.beginPath(); g.arc(X(wx), Y(0.5), 0.5 * sc, 0, 7); g.fill(); }
        }
      }
      // target ghost
      const tg = target();
      if (tg) {
        const blink = 0.45 + 0.35 * Math.sin(performance.now() / 180);
        g.strokeStyle = `rgba(255,255,255,${blink + 0.2})`; g.lineWidth = 2; g.setLineDash([6, 5]);
        g.strokeRect(X(tg.x - CW / 2), Y(tg.y + CH), CW * sc, CH * sc);
        g.setLineDash([]);
        g.fillStyle = `rgba(63,181,107,${blink * 0.5})`; g.fillRect(X(tg.x - CW / 2), Y(tg.y + CH), CW * sc, CH * sc);
        g.fillStyle = '#fff'; g.font = FONT(12); g.textAlign = 'center';
        g.fillText('▼ HEDEF', X(tg.x), Y(tg.y + CH + 0.8));
        // which quay container next
        const q = quay.find((c) => c.task === S.task);
        if (q && !S.att) { g.fillText('▼ AL', X((q.x0 + q.x1) / 2), Y(q.y1 + 0.8)); }
      }
      // trolley + cables + spreader
      const [px, py] = bob();
      g.fillStyle = '#23303d'; g.fillRect(X(S.tx - 1.5), Y(HB + 1.2), 3 * sc, 1.4 * sc);
      g.strokeStyle = '#1b2430'; g.lineWidth = Math.max(1, sc * 0.12);
      g.beginPath();
      const sag = Math.min(3, S.slack * 0.8);
      for (const k of [-1, 1]) {
        const ax = S.tx + 0.8 * k, bx = px + 1.4 * k;
        g.moveTo(X(ax), Y(HB));
        if (sag > 0.05) g.quadraticCurveTo(X((ax + bx) / 2 + sag * 0.6 * k), Y((HB + py) / 2 - sag), X(bx), Y(py));
        else g.lineTo(X(bx), Y(py));
      }
      g.stroke();
      g.save();
      g.translate(X(px), Y(py));
      g.fillStyle = '#f2c230'; g.fillRect(-CW / 2 * sc, 0, CW * sc, SH * sc);
      g.fillStyle = S.att ? '#3fb56b' : S.rest ? '#f2b134' : '#e5484d';
      g.fillRect(-0.4 * sc, SH * sc * 0.2, 0.8 * sc, SH * sc * 0.6);
      g.restore();
      if (S.att) drawContainer(X(px - CW / 2), Y(py - SH), sc, S.att.color);
      // sway & wind indicators
      hud();
    }

    function drawContainer(x, y, sc, color, placed) {
      g.fillStyle = color; g.fillRect(x, y, CW * sc, CH * sc);
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1;
      for (let i = 1; i < 10; i++) { g.beginPath(); g.moveTo(x + i * CW * sc / 10, y + 2); g.lineTo(x + i * CW * sc / 10, y + CH * sc - 2); g.stroke(); }
      g.strokeStyle = 'rgba(0,0,0,.45)'; g.strokeRect(x + 0.5, y + 0.5, CW * sc - 1, CH * sc - 1);
      if (placed) { g.fillStyle = 'rgba(255,255,255,.85)'; g.font = FONT(Math.max(8, sc)); g.textAlign = 'center'; g.fillText('✓', x + CW * sc / 2, y + CH * sc * 0.65); }
    }

    function hud() {
      const W = view.w;
      const top = 50;
      const items = [
        ['SÜRE', fmtTime(S.t, 1)],
        ['KONTEYNER', `${Math.min(S.task + (S.done ? 0 : 1), 3)}/3`],
        ['CEZA', `${S.bumps + S.hard}`],
        ['SALINIM', `${Math.abs(S.th * 57.3).toFixed(1)}°`],
      ];
      let x = 10;
      g.textAlign = 'center';
      for (const [a, b] of items) {
        const w = a === 'SÜRE' ? 72 : 62;
        const bad = a === 'SALINIM' && Math.abs(S.th) > 0.06;
        g.fillStyle = bad ? 'rgba(242,177,52,.92)' : 'rgba(20,32,46,.85)'; roundRect(g, x, top, w, 42, 8); g.fill();
        g.fillStyle = '#fff'; g.font = FONT(8.5); g.fillText(a, x + w / 2, top + 13);
        g.font = DISPLAY(19); g.fillText(b, x + w / 2, top + 35);
        x += w + 5;
      }
      // wind
      const wv = L.wind;
      g.fillStyle = 'rgba(20,32,46,.85)'; roundRect(g, W - 92, top, 82, 42, 8); g.fill();
      g.fillStyle = '#fff'; g.font = FONT(8.5); g.fillText('RÜZGAR', W - 51, top + 13);
      g.font = FONT(12); g.fillText(Math.abs(wv) < 0.05 ? '—' : wv > 0 ? `${Math.round(wv * 40)} ▶` : `◀ ${Math.round(-wv * 40)}`, W - 51, top + 33);
      if (S.msgT > 0) {
        g.globalAlpha = Math.min(1, S.msgT * 2);
        g.fillStyle = '#fff'; g.font = DISPLAY(34); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8;
        g.fillText(S.msg, W / 2, view.h * 0.3);
        g.shadowBlur = 0; g.globalAlpha = 1;
      }
      if (!S.started) {
        g.fillStyle = 'rgba(20,32,46,.8)'; roundRect(g, W / 2 - 160, view.h - 44, 320, 26, 13); g.fill();
        g.fillStyle = '#fff'; g.font = FONT(11, 600);
        g.fillText('AL yazan konteynere in, KİLİT ile tut, HEDEF\'e bırak', W / 2, view.h - 27);
      }
    }

    return { destroy() { loopH.stop(); motor.stop(); ctl.destroy(); window.removeEventListener('keydown', onKey); cv.dispose(); } };
  },
};
