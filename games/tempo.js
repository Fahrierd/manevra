// TEMPO — daily race pacing strategy
import { createCanvas, roundRect, FONT, DISPLAY } from '../js/canvas-kit.js';
import { createLoop } from '../js/three-kit.js';
import { createControls } from '../js/controls.js';
import { makeRng, clamp, vibrate } from '../js/core.js';
import { sfx } from '../js/audio.js';
const fmtTime = (sec) => { const t = Math.max(0, Math.round(sec)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s2 = t % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(s2).padStart(2, '0')}` : `${m}:${String(s2).padStart(2, '0')}`; };

const VT = 4.0;           // threshold speed m/s (4:10 /km)
const K_DRAIN = 4.4, K_REC = 4.4;
const RACES = [
  { name: 'Sahil', d: 10000 }, { name: 'Tepe Koşusu', d: 10000 }, { name: 'Liman', d: 5000 },
  { name: 'Orman', d: 15000 }, { name: 'Gece Koşusu', d: 10000 }, { name: 'Kanyon', d: 10000 }, { name: 'Şehir', d: 5000 },
];

function course(seed) {
  const r = makeRng(seed);
  const race = r.pick(RACES);
  const D = race.d;
  const hills = Array.from({ length: 3 }, (_, i) => ({ a: r.range(4, i === 0 ? 30 : 14), l: r.range(900, 4200) / (i + 1), p: r.range(0, 6.28) }));
  const elev = (x) => hills.reduce((s, h) => s + h.a * Math.sin((x / h.l) * 2 * Math.PI + h.p), 0);
  const W0 = r.pick([0, 2, 3.5, 5]);
  const wp = r.range(0, 6.28), wl = r.range(1500, 3500);
  const wind = (x) => W0 * Math.sin(x / wl * 2 * Math.PI + wp); // + = headwind (m/s)
  const night = race.name === 'Gece Koşusu';
  const title = `${race.name} ${D % 1000 ? (D / 1000).toFixed(1) : D / 1000}K`;
  return { D, elev, wind, W0, title, night, r };
}

function grade(C, x) { return (C.elev(x + 5) - C.elev(x - 5)) / 10; }
function speedAt(C, x, e) {
  // additive resistance model: hills and headwind cost a fixed amount of speed,
  // so extra effort buys more time where you are slow (uphill / into the wind)
  const gr = grade(C, x);
  let v = VT * (e - 2.8 * Math.max(gr, 0) + 1.6 * Math.max(-gr, 0)) - 0.12 * C.wind(x);
  return clamp(v, 0.8, VT * 1.2);
}
function stepEnergy(wp, e, dt) {
  if (e > 1) wp -= (e - 1) * K_DRAIN * dt;
  else wp += (1 - e) * K_REC * dt;
  return clamp(wp, 0, 100);
}
// constant-effort pacer that finishes with W' ~ 0
function pacer(C) {
  const run = (e) => {
    let x = 0, t = 0, wp = 100, bonked = false;
    const splits = [];
    while (x < C.D) {
      const dt = 1;
      x += speedAt(C, x, e) * dt; t += dt;
      wp = stepEnergy(wp, e, dt);
      if (wp <= 0) bonked = true;
      if (splits.length < Math.floor(x / 1000)) splits.push(t);
    }
    return { t, wp, splits, bonked };
  };
  let lo = 0.9, hi = 1.2;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    const res = run(m);
    if (!res.bonked) lo = m; else hi = m;
  }
  return { e: lo, ...run(lo) };
}

export default {
  id: 'tempo',
  name: 'Tempo',
  tagline: 'Enerjini yönet: yokuşta bas, inişte toparlan, tavşanı geç.',
  color: '#8a4fb8',
  better: 'lower',
  dailyMode: 'best',
  cta: 'Start çizgisine geç',
  isNew: true,
  icon: `<svg viewBox="0 0 64 64"><path d="M4 52 L18 40 L30 46 L44 26 L60 34" stroke="#fff" stroke-width="3" fill="none" stroke-linejoin="round"/><circle cx="36" cy="10" r="5" fill="#fff"/><path d="M34 16 L30 30 L22 34 M30 30 L36 40 L34 50 M32 20 L42 24 M32 20 L24 22" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/></svg>`,
  keys: [['↑ ↓', 'EFOR']],
  howTo: [
    'Sağdaki kol eforun. %100 eşik temponun üstü enerjini (W\') tüketir, altı geri doldurur.',
    'Enerji biterse duvara çarparsın ve yavaşlarsın, %25 toparlanana kadar hızlanamazsın.',
    'Yokuşta ve rüzgara karşı efor vermek daha çok zaman kazandırır, inişte ve arkadan rüzgarda dinlen.',
    'Şeffaf koşucu tavşan: sabit tempoda en iyi derecesi. Onu geçmek için akıllı tempo şart.',
    'Yarış hızlandırılmış oynanır (yaklaşık 1 dakika). En iyi süren sayılır.',
  ],
  scenario(seed) {
    const C = course(seed);
    let up = 0;
    for (let x = 0; x < C.D; x += 50) up += Math.max(0, C.elev(x + 50) - C.elev(x));
    return { title: C.title, subtitle: `${(C.D / 1000).toFixed(C.D % 1000 ? 1 : 0)} km · +${Math.round(up)} m tırmanış · rüzgar ${C.W0 ? `${Math.round(C.W0 * 3.6)} km/s` : 'yok'}` };
  },

  create(root, ctx) {
    const C = course(ctx.seed);
    const PC = pacer(C);
    const cv = createCanvas(root);
    const { g, view } = cv;
    const TF = (C.D / (VT * 0.95)) / 60;    // sim seconds per real second (~1 minute races)
    const S = { x: 0, t: 0, wp: 100, e: 0.95, hr: 120, bonk: false, splits: [], done: false, started: false, msg: '', msgT: 0, px: 0, pt: 0 };
    window.__S = S;

    const ctl = createControls(root, {
      sliders: [{ id: 'eff', side: 'right', label: 'EFOR', min: 0.75, max: 1.2, value: 0.95, keysUp: ['arrowup', 'w'], keysDown: ['arrowdown', 's'], keyRate: 0.35 }],
    });
    const say = (m) => { S.msg = m; S.msgT = 1.6; };
    let countdown = 3, lastCd = 4, stepT = 0, heartT = 0;

    // precompute profile
    let emin = Infinity, emax = -Infinity;
    for (let x = 0; x <= C.D; x += 25) { const e = C.elev(x); emin = Math.min(emin, e); emax = Math.max(emax, e); }
    const rnd = makeRng(ctx.seed ^ 0x777);
    const deco = Array.from({ length: Math.ceil(C.D / 60) }, (_, i) => ({ x: i * 60 + rnd.range(0, 50), t: rnd.pick(['tree', 'tree', 'bush', 'fan', 'lamp']), h: rnd.range(0.7, 1.4) }));

    const loop = createLoop((dt) => {
      ctl.update(dt);
      if (countdown > 0) {
        countdown -= dt;
        if (Math.ceil(countdown) < lastCd && countdown > 0) { lastCd = Math.ceil(countdown); sfx.countdown(false); }
        if (countdown <= 0) { S.started = true; ctx.attemptStarted(); say('START!'); vibrate(30); sfx.countdown(true); }
        draw(); return;
      }
      if (!S.done) {
        stepT -= dt * (2.4 + S.e * 1.2); if (stepT <= 0) { stepT = 1; sfx.step(); }
        heartT -= dt; if (S.hr > 178 && heartT <= 0) { heartT = 0.75; sfx.heart(); }
      }
      if (!S.done) {
        const steps = 10, h = (dt * TF) / steps;
        for (let i = 0; i < steps && !S.done; i++) {
          let e = ctl.sliders.eff;
          if (S.bonk) e = Math.min(e, 0.85);
          S.e = e;
          S.x += speedAt(C, S.x, e) * h; S.t += h;
          S.wp = stepEnergy(S.wp, e, h);
          if (S.wp <= 0 && !S.bonk) { S.bonk = true; say('DUVAR!'); vibrate(120); sfx.fail(); }
          if (S.bonk && S.wp > 25) { S.bonk = false; say('TOPARLANDIN'); }
          S.hr += ((128 + 62 * e) - S.hr) * Math.min(1, h / 25);
          if (S.splits.length < Math.floor(S.x / 1000) && S.x < C.D) {
            S.splits.push(S.t);
            const k = S.splits.length - 1;
            const lap = S.t - (S.splits[k - 1] || 0);
            const dPc = S.t - PC.splits[k];
            say(`${k + 1}. KM ${fmtTime(lap, 0)}`); sfx.checkpoint();
            S.subMsg = `${dPc <= 0 ? '−' : '+'}${Math.abs(dPc).toFixed(0)} sn tavşana göre`;
          }
          if (S.x >= C.D) { S.x = C.D; finish(); }
        }
        // pacer position at same sim time
        S.px = pacerPos(S.t);
      }
      if (S.msgT > 0) S.msgT -= dt;
      draw();
    });

    // pacer position lookup by time (simulate once with 1 s resolution)
    const ptrace = [];
    {
      let x = 0, wp = 100, bonk = false;
      for (let t = 0; x < C.D + 50; t++) {
        ptrace.push(x);
        const ee = bonk ? Math.min(PC.e, 0.85) : PC.e;
        x += speedAt(C, x, ee); wp = stepEnergy(wp, ee, 1);
        if (wp <= 0) bonk = true; else if (wp > 25) bonk = false;
      }
    }
    function pacerPos(t) { const i = Math.floor(t); const f = t - i; const a = ptrace[Math.min(i, ptrace.length - 1)], b = ptrace[Math.min(i + 1, ptrace.length - 1)]; return a + (b - a) * f; }

    function finish() {
      S.done = true;
      // last split (partial km)
      const total = S.t;
      const delta = total - PC.t;
      const em = S.splits.map((t, k) => {
        const lap = t - (S.splits[k - 1] || 0), plap = PC.splits[k] - (PC.splits[k - 1] || 0);
        return lap < plap - 1 ? '🟩' : lap <= plap + 2 ? '🟨' : '🟥';
      });
      say('BİTİŞ!');
      const pace = total / (C.D / 1000);
      ctx.finish({
        success: true,
        score: +total.toFixed(1),
        headline: fmtTime(total, 0),
        title: delta < 0 ? 'Tavşanı geçtin!' : 'Bitiş!',
        subline: `${C.title} · ortalama ${fmtTime(pace, 0)}/km`,
        details: [
          ['Süre', fmtTime(total, 0)],
          ['Tavşan', `${fmtTime(PC.t, 0)} (${delta <= 0 ? '−' : '+'}${Math.abs(delta).toFixed(0)} sn)`],
          ['Ortalama tempo', `${fmtTime(pace, 0)} /km`],
          ...S.splits.map((t, k) => [`${k + 1}. km`, fmtTime(t - (S.splits[k - 1] || 0), 0)]),
        ],
        share: `🏃 ${fmtTime(total, 0)} · tavşan ${delta <= 0 ? '−' : '+'}${Math.abs(delta).toFixed(0)} sn\n${em.join('')}`,
        delay: 1200,
      });
    }

    function draw() {
      const W = view.w, H = view.h;
      const night = C.night;
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, night ? '#101c33' : '#f7c59f'); sky.addColorStop(1, night ? '#2c3e66' : '#fde9d4');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      // view: 120 m wide window around runner
      const span = Math.max(120, W / 5);
      const sc = W / span;
      const camX = S.x + span * 0.15;
      const baseY = H * 0.68;
      const yScale = 2.2;
      const X = (x) => W / 2 + (x - camX) * sc;
      const Y = (x) => baseY - (C.elev(x) - C.elev(S.x)) * yScale;
      // far mountains
      g.fillStyle = night ? '#1d2c4a' : '#e2a98b';
      g.beginPath(); g.moveTo(0, H);
      for (let px = 0; px <= W + 10; px += 10) g.lineTo(px, baseY - 90 - 40 * Math.sin((px + S.x * 0.3) * 0.006) - 20 * Math.sin((px + S.x * 0.3) * 0.017));
      g.lineTo(W, H); g.fill();
      // ground
      g.fillStyle = night ? '#24402e' : '#8cbf6a';
      g.beginPath(); g.moveTo(0, H);
      for (let px = -10; px <= W + 10; px += 6) { const x = camX + (px - W / 2) / sc; g.lineTo(px, Y(x) + 10); }
      g.lineTo(W, H); g.fill();
      // road
      g.strokeStyle = night ? '#3d4450' : '#5a5e64'; g.lineWidth = 14;
      g.beginPath();
      for (let px = -10; px <= W + 10; px += 6) { const x = camX + (px - W / 2) / sc; px === -10 ? g.moveTo(px, Y(x) + 4) : g.lineTo(px, Y(x) + 4); }
      g.stroke();
      // deco
      for (const d of deco) {
        const px = X(d.x);
        if (px < -40 || px > W + 40) continue;
        const gy = Y(d.x) - 2;
        if (d.t === 'tree') { g.fillStyle = night ? '#16301f' : '#3f7a44'; g.beginPath(); g.arc(px, gy - 26 * d.h, 14 * d.h, 0, 7); g.fill(); g.fillStyle = '#6b4a2b'; g.fillRect(px - 2, gy - 14 * d.h, 4, 14 * d.h); }
        else if (d.t === 'bush') { g.fillStyle = night ? '#1b3a26' : '#5c9a4a'; g.beginPath(); g.arc(px, gy - 5, 8 * d.h, 0, 7); g.fill(); }
        else if (d.t === 'lamp') { g.fillStyle = '#555'; g.fillRect(px - 1.5, gy - 40, 3, 40); g.fillStyle = night ? '#fff3c4' : '#ddd'; g.beginPath(); g.arc(px, gy - 40, 4, 0, 7); g.fill(); }
        else { g.fillStyle = ['#d9412b', '#2f6fb5', '#f2c230'][Math.floor(d.x) % 3]; g.fillRect(px - 4, gy - 18, 8, 12); g.beginPath(); g.arc(px, gy - 22, 4, 0, 7); g.fill(); }
      }
      // km markers & finish
      for (let k = 1000; k <= C.D; k += 1000) {
        const px = X(k); if (px < -40 || px > W + 40) continue;
        const gy = Y(k);
        if (k === C.D) {
          g.fillStyle = '#fff'; g.fillRect(px - 2, gy - 70, 4, 70); g.fillRect(px + 60, gy - 70, 4, 70);
          for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#111' : '#fff'; g.fillRect(px + i * 8, gy - 74, 8, 10); }
        } else {
          g.fillStyle = '#ff6b3d'; g.fillRect(px - 1.5, gy - 44, 3, 44); roundRect(g, px - 18, gy - 62, 36, 20, 5); g.fill();
          g.fillStyle = '#fff'; g.font = FONT(11); g.textAlign = 'center'; g.fillText(`${k / 1000} KM`, px, gy - 48);
        }
      }
      // pacer
      if (S.started) drawRunner(X(S.px), Y(S.px), S.t * 1.6, 0.4, '#fff');
      // runner
      drawRunner(X(S.x), Y(S.x), S.t * (1.2 + S.e * 0.8), 1, S.bonk ? '#e5484d' : '#ff6b3d');
      hud(W, H);
    }

    function drawRunner(px, py, ph, alpha, color) {
      const s = 1.15;
      g.globalAlpha = alpha;
      g.strokeStyle = color; g.lineCap = 'round'; g.lineWidth = 5 * s;
      const a = Math.sin(ph * 3), b = Math.sin(ph * 3 + Math.PI);
      const hip = [px, py - 26 * s], sh = [px + 3 * s, py - 44 * s];
      g.beginPath(); g.moveTo(...hip); g.lineTo(sh[0], sh[1]); g.stroke();
      for (const k of [a, b]) {
        g.beginPath(); g.moveTo(...hip); g.lineTo(px + k * 9 * s, py - 13 * s); g.lineTo(px + k * 12 * s - 3, py - 2); g.stroke();
        g.beginPath(); g.moveTo(sh[0], sh[1] + 2); g.lineTo(sh[0] - k * 8 * s, sh[1] + 12 * s); g.lineTo(sh[0] - k * 6 * s + 5, sh[1] + 18 * s); g.stroke();
      }
      g.fillStyle = color; g.beginPath(); g.arc(sh[0] + 2, sh[1] - 8 * s, 6 * s, 0, 7); g.fill();
      g.globalAlpha = 1;
    }

    function hud(W, H) {
      const top = 52;
      const pace = 1000 / Math.max(0.5, speedAt(C, S.x, S.e));
      const flatPace = 1000 / (VT * ctl.sliders.eff);
      const gap = S.x - S.px;
      const items = [
        ['SÜRE', fmtTime(S.t, 0)],
        ['MESAFE', `${(S.x / 1000).toFixed(2)}`],
        ['TEMPO', fmtTime(pace, 0)],
        ['NABIZ', `${Math.round(S.hr)}`],
        ['TAVŞAN', `${gap >= 0 ? '+' : '−'}${Math.abs(gap).toFixed(0)} m`],
      ];
      let x = 10;
      g.textAlign = 'center';
      for (const [a, b] of items) {
        const w = W < 480 ? Math.floor((W - 40) / 5) : 62;
        const st = a === 'TAVŞAN' ? (gap >= 0 ? 'rgba(63,181,107,.92)' : 'rgba(229,72,77,.9)') : 'rgba(20,32,46,.85)';
        g.fillStyle = st; roundRect(g, x, top, w, 42, 8); g.fill();
        g.fillStyle = '#fff'; g.font = FONT(8.5); g.fillText(a, x + w / 2, top + 13);
        g.font = DISPLAY(18); g.fillText(b, x + w / 2, top + 35);
        x += w + 5;
      }
      // energy bar
      const ew = Math.min(320, W - 130), ex = 10, ey = top + 52;
      g.fillStyle = 'rgba(20,32,46,.85)'; roundRect(g, ex, ey, ew, 22, 11); g.fill();
      g.fillStyle = S.wp > 50 ? '#3fb56b' : S.wp > 20 ? '#f2b134' : '#e5484d';
      roundRect(g, ex + 3, ey + 3, Math.max(0, (ew - 6) * S.wp / 100), 16, 8); g.fill();
      g.fillStyle = '#fff'; g.font = FONT(10); g.textAlign = 'left'; g.fillText(`ENERJİ ${Math.round(S.wp)}%`, ex + 10, ey + 15);
      // effort label near slider
      g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = FONT(11);
      const ef = ctl.sliders.eff;
      g.fillStyle = 'rgba(20,32,46,.85)'; roundRect(g, W - 190, H - 250, 104, 40, 8); g.fill();
      g.fillStyle = ef > 1 ? '#ffb4a1' : '#c6f0d2'; g.font = DISPLAY(18); g.textAlign = 'center';
      g.fillText(`%${Math.round(ef * 100)}`, W - 138, H - 226);
      g.fillStyle = '#fff'; g.font = FONT(9); g.fillText(`düzde ${fmtTime(flatPace, 0)}/km`, W - 138, H - 214);
      // grade + wind
      const gr = grade(C, S.x) * 100, wnd = C.wind(S.x);
      const gtop = W < 480 ? top + 50 : top;
      g.fillStyle = 'rgba(20,32,46,.85)'; roundRect(g, W - 100, gtop, 90, 42, 8); g.fill();
      g.fillStyle = '#fff'; g.font = FONT(10); g.textAlign = 'center';
      g.fillText(`${gr >= 0 ? '↗' : '↘'} %${Math.abs(gr).toFixed(1)}`, W - 55, gtop + 17);
      g.fillText(Math.abs(wnd) < 0.5 ? 'rüzgar yok' : wnd > 0 ? `karşıdan ${Math.round(wnd * 3.6)}` : `arkadan ${Math.round(-wnd * 3.6)}`, W - 55, gtop + 33);
      // course profile
      const pw = Math.min(W - 190, 520), ph = 46, ppx = 12, ppy = H - ph - 14;
      g.fillStyle = 'rgba(20,32,46,.8)'; roundRect(g, ppx, ppy, pw, ph, 8); g.fill();
      g.beginPath();
      for (let i = 0; i <= 120; i++) {
        const x = (C.D * i) / 120;
        const yy = ppy + ph - 6 - ((C.elev(x) - emin) / (emax - emin + 1)) * (ph - 14);
        i ? g.lineTo(ppx + 6 + (pw - 12) * i / 120, yy) : g.moveTo(ppx + 6, yy);
      }
      g.strokeStyle = '#cfd9e4'; g.lineWidth = 2; g.stroke();
      const mk = (xx, c) => { g.fillStyle = c; g.beginPath(); g.arc(ppx + 6 + (pw - 12) * (xx / C.D), ppy + ph - 6 - ((C.elev(xx) - emin) / (emax - emin + 1)) * (ph - 14), 5, 0, 7); g.fill(); };
      mk(S.px, 'rgba(255,255,255,.6)'); mk(S.x, '#ff6b3d');
      // messages
      if (countdown > 0) { g.fillStyle = '#fff'; g.font = DISPLAY(70); g.textAlign = 'center'; g.fillText(String(Math.ceil(countdown)), W / 2, H * 0.4); }
      if (S.msgT > 0) {
        g.globalAlpha = Math.min(1, S.msgT * 2);
        g.fillStyle = '#fff'; g.font = DISPLAY(34); g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8;
        g.fillText(S.msg, W / 2, H * 0.32);
        if (S.subMsg && S.msg.includes('KM')) { g.font = FONT(13); g.fillText(S.subMsg, W / 2, H * 0.32 + 22); }
        g.shadowBlur = 0; g.globalAlpha = 1;
      }
    }

    return { destroy() { loop.stop(); ctl.destroy(); cv.dispose(); } };
  },
};
