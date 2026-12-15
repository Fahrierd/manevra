// PİST — daily airliner landing (side view)
import { createCanvas, roundRect, FONT, DISPLAY } from '../js/canvas-kit.js';
import { createLoop } from '../js/three-kit.js';
import { createControls } from '../js/controls.js';
import { makeRng, clamp, vibrate } from '../js/core.js';
import { sfx, loop as audioLoop } from '../js/audio.js';


const D2R = Math.PI / 180;
const KT = 0.514444;
const FT = 3.28084;
const AIM = 300;           // aim point distance from threshold (m)
const VREF = 66;           // m/s ≈ 128 kt
const G = 9.81;
const KL = 0.0045;

const AIRPORTS = ['Kuzeyburun', 'Ilıca', 'Karaova', 'Gölbaşı', 'Sarıyurt', 'Akkaya', 'Denizli Ova', 'Yelkenli', 'Mavikent', 'Çamova', 'Tepeköy', 'Bozkır'];
const TIMES = [
  { key: 'gunduz', name: 'Gündüz', sky: ['#7fc3ea', '#d8eef7'], ground: '#7fae5a', far: '#9fc2a8', light: 1 },
  { key: 'aksam', name: 'Gün batımı', sky: ['#f08a5d', '#ffd59e'], ground: '#6d8a4a', far: '#b07a6a', light: 0.8 },
  { key: 'gece', name: 'Gece', sky: ['#0d1a2e', '#2a3b5c'], ground: '#1f2d22', far: '#22314a', light: 0.25 },
  { key: 'bulut', name: 'Kapalı', sky: ['#9aa8b4', '#d5dbe0'], ground: '#6f9a55', far: '#93a4a6', light: 0.85 },
];

function conditions(seed) {
  const r = makeRng(seed);
  const name = r.pick(AIRPORTS);
  const code = 'LT' + String.fromCharCode(65 + r.int(0, 25)) + String.fromCharCode(65 + r.int(0, 25));
  const rwy = String(r.int(1, 36)).padStart(2, '0');
  const len = Math.round(r.range(1500, 2800) / 50) * 50;
  const head = r.chance(0.15) ? -r.range(2, 7) : r.range(0, 24);  // knots (+ headwind)
  const gust = r.chance(0.5) ? r.range(3, 14) : 0;
  const turb = r.pick([0.2, 0.4, 0.7, 1.0, 1.3]);
  const time = r.pick(TIMES);
  const sea = r.chance(0.35);
  const vis = r.chance(0.3) ? r.range(1200, 2500) : 99999;
  const shear = r.chance(0.25) ? r.range(-6, -2) : 0; // knots lost near ground
  return { name, code, rwy, len, head, gust, turb, time, sea, vis, shear };
}

export default {
  id: 'pist',
  name: 'Pist',
  tagline: 'Rüzgara, türbülansa ve kısa piste rağmen yağ gibi indir.',
  color: '#2f6fb5',
  better: 'higher',
  dailyMode: 'best',
  cta: 'Yaklaşmaya başla',
  isNew: true,
  icon: `<svg viewBox="0 0 64 64"><path d="M6 46 H58" stroke="#1b2430" stroke-width="6"/><path d="M10 46 H18 M26 46 H34 M42 46 H50" stroke="#fff" stroke-width="2"/><g transform="rotate(-10 32 26)"><rect x="12" y="20" width="38" height="9" rx="4.5" fill="#fff"/><path d="M14 22 L8 12 L15 12 L22 21 Z" fill="#fff"/><path d="M26 25 L40 34 L44 34 L36 25Z" fill="#dfe6ee"/><rect x="40" y="21" width="6" height="3" rx="1" fill="#1b2430"/></g><circle cx="10" cy="56" r="2.5" fill="#e5484d"/><circle cx="17" cy="56" r="2.5" fill="#e5484d"/><circle cx="24" cy="56" r="2.5" fill="#fff"/><circle cx="31" cy="56" r="2.5" fill="#fff"/></svg>`,
  keys: [['W S', 'GAZ'], ['↑ ↓', 'BURUN'], ['F', 'YENİDEN']],
  howTo: [
    'Uçak piste yaklaşıyor. Gaz kolu (sol) hızı, burun kolu (sağ) iniş açısını ayarlar.',
    'Pist kenarındaki 4 ışık (PAPI) süzülüş açını gösterir: 2 beyaz + 2 kırmızı = tam isabet. Hepsi beyazsa yüksektesin, hepsi kırmızıysa alçaktasın.',
    'Hedef hız ~128 kt. Yere değmeden hemen önce gazı kes ve burnu hafifçe kaldır (flare).',
    'Puan: dikey hız (yumuşak iniş), hedef noktaya yakınlık ve doğru hız. Sert iniş, pistten önce yere değmek ya da pisti aşmak kazadır.',
    'Her gün yeni meydan, yeni rüzgar ve görüş. En yüksek puanın sayılır.',
  ],
  scenario(seed) {
    const c = conditions(seed);
    const w = c.head >= 0 ? `${Math.round(c.head)} kt karşıdan` : `${Math.round(-c.head)} kt arkadan`;
    return {
      title: `${c.name} (${c.code}) · Pist ${c.rwy}`,
      subtitle: `${c.len} m pist · rüzgar ${w}${c.gust ? `, ani ${Math.round(c.gust)} kt` : ''} · ${c.time.name}${c.vis < 9000 ? ' · sis' : ''}${c.sea ? ' · denizden yaklaşma' : ''}`,
    };
  },

  create(root, ctx) {
    const C = conditions(ctx.seed);
    const rnd = makeRng(ctx.seed ^ 0x1234);
    const cv = createCanvas(root);
    const { g, view } = cv;

    // noise for turbulence
    const waves = Array.from({ length: 5 }, () => ({ f: rnd.range(0.1, 0.9), p: rnd.range(0, 6.28), a: rnd.range(0.4, 1) }));
    const turbAt = (t, k) => waves.reduce((s, w, i) => s + Math.sin(t * w.f * (1 + k * 0.7) + w.p + i * k) * w.a, 0) / 2.5;

    const startX = -3200;
    const startY = (AIM - startX) * Math.tan(3 * D2R);
    const S = {
      x: startX, y: startY, vx: VREF + 0, vy: -VREF * Math.tan(3 * D2R), pitch: 0.9, thr: 0.18,
      t: 0, phase: 'air', bounces: 0, tail: false, td: null, started: false, done: false, maxG: 0,
      calls: new Set(), msg: '', msgT: 0, stall: false,
    };
    // equilibrium-ish airspeed vector including wind
    window.__S = S;
    const jet = audioLoop('jet'), air = audioLoop('wind');
    const headMs = C.head * KT;
    S.vx = VREF * Math.cos(3 * D2R) - headMs;

    const ctl = createControls(root, {
      sliders: [
        { id: 'thr', side: 'left', label: 'GAZ', min: 0, max: 1, value: 0.18, keysUp: ['w'], keysDown: ['s'], keyRate: 0.5 },
        { id: 'pitch', side: 'right', label: 'BURUN', min: -1, max: 1, value: 0, spring: 0, keysUp: ['arrowup'], keysDown: ['arrowdown'], keyRate: 2.5 },
      ],
    });
    const onKey = (e) => { if (e.key.toLowerCase() === 'f') ctx.restart(); };
    window.addEventListener('keydown', onKey);

    const say = (m) => { S.msg = m; S.msgT = 1.4; };

    const clouds = Array.from({ length: 14 }, () => ({ x: rnd.range(-4000, 3500), y: rnd.range(120, 420), w: rnd.range(80, 220), p: rnd.range(0.25, 0.7) }));
    const trees = Array.from({ length: 70 }, () => ({ x: rnd.range(-3500, C.len + 1500), h: rnd.range(8, 18) })).filter((t) => (t.x < -120 || t.x > C.len + 80) && !(C.sea && t.x < -150));

    let viewScale = 1.4;
    const loop = createLoop((dt) => {
      ctl.update(dt);
      const thrIn = ctl.sliders.thr, stick = ctl.sliders.pitch;
      if (!S.started && (Math.abs(stick) > 0.05 || Math.abs(thrIn - 0.18) > 0.02)) { S.started = true; ctx.attemptStarted(); }
      if (!S.started) S.started = S.t > 1.5 && (ctx.attemptStarted(), true);
      const steps = 6, h = dt / steps;
      for (let i = 0; i < steps && !S.done; i++) step(h, thrIn, stick);
      if (S.msgT > 0) S.msgT -= dt;
      const as = Math.hypot(S.vx + C.head * KT, S.vy);
      jet.set({ level: S.done ? 0 : 0.35 + S.thr * 0.9, pitch: S.thr });
      air.set({ level: S.done ? 0 : clamp(as / 80, 0, 1) * (S.phase === 'air' ? 0.8 : 0.4), pitch: clamp(as / 90, 0, 1) });
      draw();
    });

    function step(h, thrIn, stick) {
      S.t += h;
      S.thr += (thrIn - S.thr) * Math.min(1, h * 1.6); // engine spool
      // wind
      const alt = Math.max(0, S.y);
      const shearK = C.shear ? clamp(1 - alt / 60, 0, 1) : 0;
      const head = (C.head + C.gust * Math.max(0, turbAt(S.t, 1)) + C.shear * shearK) * KT;
      const wy = C.turb * 1.6 * turbAt(S.t * 1.7, 2) * clamp(alt / 30, 0.2, 1);
      if (S.phase === 'air') {
        // pitch control (rate command)
        S.pitch += stick * 6 * h;
        S.pitch = clamp(S.pitch, -12, 20);
        // air-relative velocity
        const ax = S.vx + head, ay = S.vy - wy;
        const V = Math.hypot(ax, ay);
        const gam = Math.atan2(ay, ax) / D2R;
        const alpha = S.pitch - gam;
        let CL = 0.09 * alpha + 0.15;
        if (alpha > 14) { CL = Math.max(0.2, 1.41 - (alpha - 14) * 0.12); S.stall = true; } else S.stall = false;
        if (alt < 15) CL *= 1 + 0.14 * (1 - alt / 15);
        const CD = 0.045 + 0.07 * CL * CL * (alt < 15 ? 0.8 : 1);
        const q = KL * V * V;
        const L = q * CL, Dg = q * CD;
        const ux = ax / V, uy = ay / V;
        // lift is perpendicular (rotate +90°)
        const fx = -uy * L - ux * Dg + Math.cos(S.pitch * D2R) * S.thr * 4.0;
        const fy = ux * L - uy * Dg + Math.sin(S.pitch * D2R) * S.thr * 4.0 - G;
        S.vx += fx * h; S.vy += fy * h;
        S.x += S.vx * h; S.y += S.vy * h;
        S.maxG = Math.max(S.maxG, (L) / G);
        // callouts
        const ft = S.y * FT;
        for (const c of [100, 50, 40, 30, 20, 10]) if (ft < c && !S.calls.has(c) && S.vy < 0) { S.calls.add(c); say(String(c)); sfx.callout(c); }
        if (S.y <= 0) touchdown();
        if (S.y > 900 || S.x > C.len + 2500) crash('Pas geçtin', 'Pisti kaçırdın');
      } else {
        // rollout
        S.y = 0; S.vy = 0;
        S.pitch = Math.max(0, S.pitch - 3 * h);
        const brake = S.pitch < 1 ? 3.2 : 0.8;
        const rev = S.thr < 0.08 ? 1.2 : 0;
        S.vx -= (brake + rev - S.thr * 4) * h;
        S.vx = Math.max(0, S.vx);
        S.x += S.vx * h;
        if (S.x > C.len && S.vx > 6) crash('Pist aşımı', 'Pistin sonunu geçtin');
        else if (S.vx < 2) finish();
      }
    }

    function touchdown() {
      const fpm = -S.vy * 196.85;
      if (S.x < 0) return crash(C.sea ? 'Denize indin' : 'Erken teker koydun', 'Pistten önce yere değdin');
      if (S.x > C.len) return crash('Pisti kaçırdın', 'Pist bitmişti');
      if (fpm > 950 || S.pitch < -2.5) return crash('Sert iniş', `${Math.round(fpm)} fpm`);
      if (!S.td) S.td = { x: S.x, fpm, kt: (S.vx + C.head * KT) / KT, pitch: S.pitch };
      if (S.pitch > 11.5 && !S.tail) { S.tail = true; say('KUYRUK SÜRTTÜ'); }
      if (fpm > 560) {
        S.bounces++; S.vy = -S.vy * 0.32; S.y = 0.05; say('ZIPLADI!'); vibrate(80); sfx.touchdown(false);
        return;
      }
      if (S.bounces) S.td = { ...S.td, settle: S.x };
      S.phase = 'ground'; S.y = 0;
      vibrate(fpm < 200 ? 15 : 50); sfx.touchdown(fpm < 300);
      say(fpm < 150 ? 'YAĞ GİBİ!' : fpm < 300 ? 'GÜZEL!' : 'İNDİ');
    }

    function crash(title, sub) {
      if (S.done) return;
      S.done = true; S.crashed = true;
      say('KAZA');
      vibrate(200); sfx.crash();
      ctx.finish({
        success: false, score: 0, headline: '0 puan', title, subline: sub,
        details: [['Meydan', `${C.name} ${C.rwy}`], ['Sonuç', title]],
        share: `🛬 ${title.toUpperCase()} 💥`, delay: 900,
      });
    }

    function finish() {
      if (S.done) return;
      S.done = true;
      const td = S.td;
      const sinkPts = 40 * clamp(1 - (td.fpm - 110) / 450, 0, 1);
      const err = td.x - AIM;
      const ptPts = 35 * clamp(1 - Math.max(0, Math.abs(err) - 40) / 360, 0, 1);
      const spdPts = 15 * clamp(1 - Math.max(0, Math.abs(td.kt - VREF / KT) - 5) / 20, 0, 1);
      const remain = C.len - S.x;
      const stopPts = 10 * clamp(remain / 400, 0, 1);
      const score = Math.max(0, Math.round(sinkPts + ptPts + spdPts + stopPts - S.bounces * 12 - (S.tail ? 15 : 0)));
      const butter = td.fpm < 150 ? '🧈' : td.fpm < 300 ? '✅' : '⚠️';
      ctx.finish({
        success: true,
        score,
        headline: `${score} puan`,
        title: score >= 85 ? 'Yağ gibi!' : score >= 60 ? 'Güzel iniş' : 'İndin',
        subline: `${C.name} (${C.code}) · Pist ${C.rwy}`,
        details: [
          ['Dikey hız', `${Math.round(td.fpm)} fpm`],
          ['Teker koyma', `${err >= 0 ? '+' : '−'}${Math.round(Math.abs(err))} m (hedef ${AIM} m)`],
          ['Hız', `${Math.round(td.kt)} kt`],
          ['Kalan pist', `${Math.round(remain)} m`],
          ['Zıplama', S.bounces],
          ['Kuyruk sürtme', S.tail ? 'Evet' : 'Hayır'],
        ],
        share: `🛬 ${score}/100\n${butter} ${Math.round(td.fpm)} fpm · 🎯 ${err >= 0 ? '+' : '−'}${Math.round(Math.abs(err))} m${S.bounces ? ` · 🏀${S.bounces}` : ''}`,
        delay: 400,
      });
    }

    // ---------- drawing ----------
    function draw() {
      const W = view.w, H = view.h;
      const T = C.time;
      // dynamic zoom: closer to ground → bigger
      const targetScale = clamp((H * 0.55) / (S.y + 35), 0.9, 7);
      viewScale += (targetScale - viewScale) * 0.04;
      const sc = viewScale;
      const camX = S.x + W * 0.18 / sc;
      const groundY = H * 0.82;
      const camY = Math.max(0, S.y - (groundY - H * 0.45) / sc);
      const X = (x) => W / 2 + (x - camX) * sc;
      const Y = (y) => groundY - (y - camY) * sc;

      // sky
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, T.sky[0]); sky.addColorStop(1, T.sky[1]);
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      if (T.key === 'gece') {
        g.fillStyle = 'rgba(255,255,255,.7)';
        for (let i = 0; i < 60; i++) { const sx = (i * 137.5 + 13) % W, sy = (i * 71.3) % (H * 0.5); g.fillRect(sx, sy, 1.5, 1.5); }
      }
      // far hills (parallax)
      g.fillStyle = T.far;
      g.beginPath(); g.moveTo(0, H);
      for (let px = 0; px <= W + 20; px += 20) {
        const wx = (px - W / 2) / (sc * 0.15) + camX * 0.15;
        g.lineTo(px, Y(0) - 30 - 40 * Math.sin(wx * 0.004) - 25 * Math.sin(wx * 0.011 + 1));
      }
      g.lineTo(W, H); g.fill();
      // clouds
      g.fillStyle = T.key === 'gece' ? 'rgba(200,210,230,.15)' : 'rgba(255,255,255,.75)';
      for (const c of clouds) {
        const cx = W / 2 + (c.x - camX * c.p) * sc * 0.4;
        const cy = Y(c.y) ;
        if (cx < -300 || cx > W + 300) continue;
        const r = c.w * sc * 0.15;
        g.beginPath(); g.ellipse(cx, cy, r * 1.6, r * 0.5, 0, 0, 7); g.ellipse(cx + r * 0.8, cy - r * 0.25, r, r * 0.5, 0, 0, 7); g.fill();
      }
      // ground
      const gy = Y(0);
      g.fillStyle = T.ground; g.fillRect(0, gy, W, H - gy);
      if (C.sea) {
        const x0 = X(-4000), x1 = X(-140);
        g.fillStyle = T.key === 'gece' ? '#102a44' : '#3d8fc4';
        g.fillRect(x0, gy, x1 - x0, H - gy);
        g.fillStyle = 'rgba(255,255,255,.25)';
        for (let i = -4000; i < -150; i += 60) { const px = X(i + ((S.t * 8) % 60)); g.fillRect(px, gy + 4, 14, 2); }
      }
      // trees
      for (const t of trees) {
        const px = X(t.x);
        if (px < -40 || px > W + 40) continue;
        g.fillStyle = T.key === 'gece' ? '#13241a' : '#3f7a44';
        g.beginPath(); g.moveTo(px, gy - t.h * sc); g.lineTo(px - t.h * 0.35 * sc, gy); g.lineTo(px + t.h * 0.35 * sc, gy); g.fill();
      }
      // runway
      const rx0 = X(0), rx1 = X(C.len);
      g.fillStyle = '#3b3f45'; g.fillRect(rx0, gy - 2, rx1 - rx0, Math.max(6, 0.8 * sc) + 2);
      g.fillStyle = '#f4f1e6';
      for (let i = 0; i < 8; i++) g.fillRect(X(4 + i * 4), gy, 2.4 * sc, 2);       // threshold stripes
      g.fillRect(X(AIM - 20), gy - 1, 45 * sc, 3);                                    // aim point
      for (let x = 120; x < C.len - 60; x += 60) g.fillRect(X(x), gy, 30 * sc, 1.5);  // centerline
      // runway end
      g.fillStyle = '#e5484d'; g.fillRect(rx1 - 3, gy - 6, 3, 6);
      // approach lights
      for (let x = -900; x < 0; x += 60) {
        const px = X(x);
        if (px < -10 || px > W + 10) continue;
        g.fillStyle = '#555'; g.fillRect(px - 1, gy - 6 * Math.min(sc, 3), 2, 6 * Math.min(sc, 3));
        g.fillStyle = T.light < 0.5 ? '#fff6c8' : '#fffbe6';
        g.beginPath(); g.arc(px, gy - 6 * Math.min(sc, 3), T.light < 0.5 ? 3 : 2, 0, 7); g.fill();
      }
      // PAPI (world)
      const papi = papiState();
      for (let i = 0; i < 4; i++) {
        g.fillStyle = papi[i] ? '#ffffff' : '#ff3b3b';
        g.beginPath(); g.arc(X(AIM - 10 + i * 6), gy - 3, Math.max(2, sc * 0.9), 0, 7); g.fill();
      }
      // night runway edge lights
      if (T.light < 0.5) {
        g.fillStyle = '#fff3c4';
        for (let x = 0; x < C.len; x += 60) { g.beginPath(); g.arc(X(x), gy - 1, 1.6, 0, 7); g.fill(); }
      }

      // fog
      if (C.vis < 9000) {
        const d = Math.max(0, -S.x);
        const a = clamp((d - C.vis * 0.4) / C.vis, 0, 0.92);
        g.fillStyle = `rgba(220,226,232,${a})`; g.fillRect(0, 0, W, H);
      }

      // aircraft
      drawPlane(X(S.x), Y(S.y), sc);

      // ---- HUD ----
      hud(papi);
    }

    function papiState() {
      const d = AIM - S.x;
      const ang = d > 0 ? Math.atan2(Math.max(0, S.y), d) / D2R : 0;
      return [2.5, 2.83, 3.17, 3.5].map((th) => ang > th);
    }

    function drawPlane(px, py, sc) {
      const len = clamp(36 * sc, 70, 180);
      const k = len / 36;
      g.save();
      g.translate(px, py - 2.2 * k);
      g.rotate(-S.pitch * D2R);
      // gear
      g.strokeStyle = '#2a3440'; g.lineWidth = 1.4 * k * 0.6;
      g.beginPath(); g.moveTo(2 * k, 0); g.lineTo(2 * k, 2.2 * k); g.moveTo(-14 * k, 0.3 * k); g.lineTo(-14 * k, 2.2 * k); g.stroke();
      g.fillStyle = '#1b2430';
      g.beginPath(); g.arc(2 * k, 2.2 * k, 0.8 * k, 0, 7); g.arc(-14 * k, 2.2 * k, 0.6 * k, 0, 7); g.fill();
      // fuselage
      g.fillStyle = '#f7f8fa';
      roundRect(g, -16 * k, -3.6 * k, 34 * k, 4 * k, 2 * k); g.fill();
      g.beginPath(); g.moveTo(18 * k, -3.6 * k); g.quadraticCurveTo(22 * k, -1.6 * k, 18 * k, 0.4 * k); g.fill();
      // tail
      g.beginPath(); g.moveTo(-16 * k, -3.6 * k); g.lineTo(-20 * k, -11 * k); g.lineTo(-15 * k, -11 * k); g.lineTo(-9 * k, -3.6 * k); g.closePath();
      g.fillStyle = ctx.day % 2 ? '#d9412b' : '#2f6fb5'; g.fill();
      // stripe & windows
      g.fillStyle = ctx.day % 2 ? '#d9412b' : '#2f6fb5'; g.fillRect(-15 * k, -1.2 * k, 32 * k, 0.6 * k);
      g.fillStyle = '#2a3440';
      for (let i = -12; i < 14; i += 2) g.fillRect(i * k, -2.6 * k, 0.8 * k, 0.8 * k);
      g.beginPath(); g.moveTo(17 * k, -3 * k); g.lineTo(19.8 * k, -2 * k); g.lineTo(17 * k, -2 * k); g.fill();
      // wing & engine
      g.fillStyle = '#c9d1da';
      g.beginPath(); g.moveTo(4 * k, -0.6 * k); g.lineTo(-6 * k, 1.2 * k); g.lineTo(-3 * k, 1.2 * k); g.lineTo(8 * k, -0.6 * k); g.fill();
      g.fillStyle = '#8f99a5'; roundRect(g, 3 * k, 0.2 * k, 6 * k, 1.8 * k, 0.9 * k); g.fill();
      // flame/thrust indicator
      if (S.thr > 0.05) { g.fillStyle = `rgba(255,255,255,${S.thr * 0.35})`; g.fillRect(-1 * k, 0.6 * k, -S.thr * 10 * k, 0.8 * k); }
      g.restore();
    }

    function hud(papi) {
      const W = view.w;
      const ax = S.vx + C.head * KT;
      const kt = Math.round(Math.hypot(ax, S.vy) / KT);
      const fpm = Math.round(S.vy * 196.85);
      const ft = Math.max(0, Math.round(S.y * FT));
      const top = 50;
      const boxes = [
        ['HIZ', `${kt}`, 'kt', Math.abs(kt - 128) > 12 ? (kt < 110 ? 'bad' : 'warn') : 'ok'],
        ['DİKEY', `${fpm > 0 ? '+' : ''}${fpm}`, 'fpm', fpm < -1000 ? 'bad' : fpm < -900 && S.y < 30 ? 'warn' : ''],
        ['İRTİFA', `${ft}`, 'ft', ''],
        ['BURUN', `${S.pitch.toFixed(1)}°`, '', ''],
        ['GAZ', `${Math.round(S.thr * 100)}`, '%', ''],
      ];
      let x = 10;
      g.textAlign = 'center';
      for (const [lab, val, unit, st] of boxes) {
        const w = 58;
        g.fillStyle = st === 'bad' ? 'rgba(229,72,77,.92)' : st === 'warn' ? 'rgba(242,177,52,.92)' : 'rgba(20,32,46,.82)';
        roundRect(g, x, top, w, 44, 8); g.fill();
        g.fillStyle = '#fff'; g.font = FONT(8.5); g.fillText(lab, x + w / 2, top + 13);
        g.font = DISPLAY(18); g.fillText(val, x + w / 2, top + 34);
        if (unit) { g.font = FONT(7); g.fillText(unit, x + w / 2, top + 42); }
        x += w + 5;
      }
      // PAPI HUD
      const narrow = W < 640;
      const row2 = narrow ? top + 52 : top;
      const pw = 96, px = W / 2 - pw / 2, py = row2;
      g.fillStyle = 'rgba(20,32,46,.82)'; roundRect(g, px, py, pw, 30, 8); g.fill();
      for (let i = 0; i < 4; i++) { g.fillStyle = papi[i] ? '#fff' : '#ff3b3b'; g.beginPath(); g.arc(px + 18 + i * 20, py + 15, 7, 0, 7); g.fill(); }
      g.fillStyle = '#fff'; g.font = FONT(8.5); g.fillText('PAPI', W / 2, py + 42);
      // wind
      const wtxt = C.head >= 0 ? `◀ ${Math.round(C.head)} kt` : `${Math.round(-C.head)} kt ▶`;
      g.fillStyle = 'rgba(20,32,46,.82)'; roundRect(g, W - 96, row2, 86, 30, 8); g.fill();
      g.fillStyle = '#fff'; g.font = FONT(11); g.fillText(wtxt, W - 53, row2 + 19);
      g.font = FONT(8.5); g.fillText('RÜZGAR', W - 53, row2 + 42);
      // distance to threshold
      if (S.phase === 'air') {
        g.fillStyle = 'rgba(20,32,46,.7)'; roundRect(g, W / 2 - 60, row2 + 50, 120, 22, 11); g.fill();
        g.fillStyle = '#fff'; g.font = FONT(11);
        const d = AIM - S.x;
        g.fillText(d > 0 ? `Hedefe ${(d / 1000).toFixed(2)} km` : 'Hedef geçildi', W / 2, row2 + 65);
      }
      if (S.stall) { g.fillStyle = '#e5484d'; g.font = DISPLAY(36); g.fillText('STALL', W / 2, view.h * 0.35); }
      if (S.msgT > 0) {
        g.globalAlpha = Math.min(1, S.msgT * 2);
        g.fillStyle = '#fff'; g.font = DISPLAY(42);
        g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 10;
        g.fillText(S.msg, W / 2, view.h * 0.3);
        g.shadowBlur = 0; g.globalAlpha = 1;
      }
      if (S.t < 4 && S.phase === 'air') {
        g.fillStyle = 'rgba(20,32,46,.8)'; roundRect(g, W / 2 - 150, view.h - 46, 300, 26, 13); g.fill();
        g.fillStyle = '#fff'; g.font = FONT(11, 600);
        g.fillText('Solda gaz, sağda burun. 2 beyaz + 2 kırmızı ışıkta kal.', W / 2, view.h - 29);
      }
    }

    return {
      destroy() { loop.stop(); ctl.destroy(); window.removeEventListener('keydown', onKey); cv.dispose(); },
    };
  },
};
