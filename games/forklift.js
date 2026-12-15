// FORKLİFT — daily warehouse pallet puzzle (rear-wheel steering)
import { THREE, createStage, createLoop, buildVehicle, mat, box } from '../js/three-kit.js';
import { createControls } from '../js/controls.js';
import { makeRng, clamp, fmtTime, wrapAngle, vibrate } from '../js/core.js';
import { sfx, loop as audioLoop } from '../js/audio.js';

import { obbOverlap, circleObb, obbCorners, pointInObb, toLocal, place, obstacleMesh, decorMesh, zoneMesh } from '../js/lot-kit.js';

const PI = Math.PI;
const FL = { wb: 1.7, front: 0.55, rear: 2.35, w: 1.25 };
const FORK_C = 1.15;  // pallet center ahead of front axle when carried
const BAY = 2.7, DEPTH = 1.3;
const NAMES = ['Merkez Depo', 'Soğuk Hava Deposu', 'Yedek Parça Deposu', 'Kargo Aktarma', 'Gıda Deposu', 'Liman Antreposu'];
const LOADS = [0xc8372d, 0x2f6fb5, 0xe8a21a, 0x3a9b5c, 0x8a4fb8, 0xe07b28, 0xb88a52];

function generate(seed) {
  const r = makeRng(seed);
  const aisle = r.range(5.2, 6.8);
  const nTasks = r.pick([3, 3, 3, 4]);
  // rows: [y of rack face, opening direction (+1 means bays open toward +y)]
  const yMidTop = 1.3, yMidBot = -1.3;
  const yNorth = yMidTop + aisle, ySouth = yMidBot - aisle;
  const rows = [
    { face: yNorth, open: -1 },   // north row opens south
    { face: yMidTop, open: 1 },   // mid row top side opens north
    { face: yMidBot, open: -1 },  // mid row bottom side opens south
    { face: ySouth, open: 1 },    // south row opens north
  ];
  const nb = 10;
  const x0 = -16;
  const rects = [], bays = [];
  rows.forEach((row, ri) => {
    const inward = -row.open; // direction into the rack
    const yc = row.face + inward * DEPTH / 2;
    // back wall of single rows
    if (ri === 0 || ri === 3) rects.push({ kind: 'wall', x: x0 + nb * BAY / 2, y: row.face + inward * (DEPTH + 0.2), h: 0, l: nb * BAY + 0.4, w: 0.3, height: 4.5, color: 0xcfd3d6 });
    for (let i = 0; i <= nb; i++) rects.push({ kind: 'wall', x: x0 + i * BAY, y: yc, h: 0, l: 0.14, w: DEPTH, height: 4.2, color: 0x2f6fb5 });
    for (let i = 0; i < nb; i++) bays.push({ x: x0 + (i + 0.5) * BAY, y: yc, h: PI / 2 * inward, row: ri, i });
  });
  // mid divider
  rects.push({ kind: 'wall', x: x0 + nb * BAY / 2, y: 0, h: 0, l: nb * BAY + 0.4, w: 0.2, height: 4.2, color: 0x9aa0a6 });
  // choose targets & fill others
  r.shuffle(bays);
  const targets = bays.slice(0, nTasks);
  const pallets = [];
  for (const b of bays.slice(nTasks)) if (r.chance(0.72)) pallets.push({ kind: 'pallet', x: b.x, y: b.y, h: b.h, l: 1.2, w: 1.0, load: r.pick(LOADS), fixed: true });
  // staging pallets on the east dock
  const stage = [];
  for (let k = 0; k < nTasks; k++) {
    for (let tries = 0; tries < 50; tries++) {
      const p = { kind: 'pallet', x: r.range(14.5, 20), y: r.range(ySouth + 1.5, yNorth - 1.5), h: r.pick([0, PI / 2, PI, -PI / 2]) + r.range(-0.4, 0.4), l: 1.2, w: 1.0, load: r.pick(LOADS), task: k };
      if (stage.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 3.2)) continue;
      stage.push(p); break;
    }
  }
  const bounds = { x0: -22, x1: 22, y0: ySouth - DEPTH - 0.6, y1: yNorth + DEPTH + 0.6 };
  const start = { x: -19.5, y: r.pick([(yMidTop + yNorth) / 2, (yMidBot + ySouth) / 2]), h: 0 };
  return { name: r.pick(NAMES), aisle, rows, rects, targets, pallets, stage, bounds, start, nTasks };
}

export default {
  id: 'forklift',
  name: 'Forklift',
  tagline: 'Arkadan dönen forkliftle paletleri dar raflara yerleştir.',
  color: '#c99a1a',
  better: 'lower',
  dailyMode: 'best',
  cta: 'Vardiyaya başla',
  isNew: true,
  icon: `<svg viewBox="0 0 64 64"><rect x="10" y="26" width="24" height="16" rx="3" fill="#f2c230" stroke="#1b2430" stroke-width="2"/><rect x="14" y="14" width="14" height="12" fill="none" stroke="#1b2430" stroke-width="3"/><rect x="36" y="10" width="4" height="34" fill="#1b2430"/><rect x="40" y="38" width="16" height="3" fill="#1b2430"/><rect x="42" y="30" width="12" height="8" fill="#b88a52"/><circle cx="16" cy="46" r="5" fill="#1b2430"/><circle cx="30" cy="46" r="5" fill="#1b2430"/></svg>`,
  keys: [['W ↑', 'İLERİ'], ['S ↓', 'GERİ'], ['A D', 'DİREKSİYON'], ['SPACE', 'KALDIR/İNDİR'], ['C', 'KAMERA']],
  howTo: [
    'Sarı halkalı paleti al, rafta yanıp sönen yere koy. Forklift ARKA tekerlerden döner, kuyruğu savrulur.',
    'Direksiyon: ◀ ▶ (ya da A/D) basılı tuttukça döner, bırakınca düzelir.',
    'Çatalları paletin ortasına hizala, dur ve KALDIR. Rafa düz gir, dur ve İNDİR.',
    'Çarpma +5 sn. Raftaki hizalama ne kadar iyiyse ceza o kadar az.',
    'Parmağını ekranda sürükleyerek kamerayı çevirebilirsin. En iyi süren sayılır.',
  ],
  scenario(seed) {
    const G = generate(seed);
    return { title: G.name, subtitle: `${G.nTasks} palet · koridor ${G.aisle.toFixed(1)} m` };
  },

  create(root, ctx) {
    const G = generate(ctx.seed);
    const stageObj = createStage(root, { quality: ctx.settings.quality || 'high', bg: 0x3a4350, fov: 50 });
    const { scene, camera, renderer } = stageObj;
    // floor + walls
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), mat(0x9a9d9f));
    floor.rotation.x = -PI / 2; floor.receiveShadow = true; scene.add(floor);
    const B = G.bounds;
    const wallH = 0.9;
    for (const [x, y, l, w] of [[0, B.y0 - 0.3, B.x1 - B.x0 + 0.6, 0.6], [0, B.y1 + 0.3, B.x1 - B.x0 + 0.6, 0.6], [B.x0 - 0.3, 0, 0.6, B.y1 - B.y0], [B.x1 + 0.3, 0, 0.6, B.y1 - B.y0]]) {
      scene.add(place(box(l, wallH, w, 0xd5d8da, 0, wallH / 2, 0), x, y, 0));
    }
    // aisle markings
    for (const row of G.rows) scene.add(decorMesh({ k: 'line', x1: -16, y1: row.face + row.open * 0.25, x2: 11, y2: row.face + row.open * 0.25, color: 0xf2c230, wd: 0.12 }));
    scene.add(decorMesh({ k: 'rect', x: 17.3, y: 0, l: 8, w: B.y1 - B.y0 - 2, color: 0x8a8d90, z: 0.015 }));
    scene.add(decorMesh({ k: 'line', x1: 13.3, y1: B.y0 + 1, x2: 13.3, y2: B.y1 - 1, color: 0xf2c230, wd: 0.15 }));
    G.rects.forEach((o) => {
      const m = obstacleMesh(o);
      scene.add(m);
    });
    // rack beams (visual)
    for (const row of G.rows) {
      const inward = -row.open;
      for (const h of [1.6, 3.0]) {
        scene.add(place(box(10 * BAY, 0.12, 0.1, 0xe07b28, 0, h, 0), -16 + 5 * BAY, row.face + inward * 0.05, 0));
        scene.add(place(box(10 * BAY, 0.12, 0.1, 0xe07b28, 0, h, 0), -16 + 5 * BAY, row.face + inward * (DEPTH - 0.05), 0));
        scene.add(place(box(10 * BAY, 0.04, DEPTH, 0x9aa0a6, 0, h + 0.08, 0), -16 + 5 * BAY, row.face + inward * DEPTH / 2, 0));
      }
    }
    const rackPallets = G.pallets.map((p) => { const m = obstacleMesh(p); scene.add(m); return { ...p, m }; });
    // upper-level pallets for looks
    const rr = makeRng(ctx.seed ^ 0x51);
    for (const row of G.rows) for (let i = 0; i < 10; i++) for (const h of [1.7, 3.1]) if (rr.chance(0.6)) {
      const m = obstacleMesh({ kind: 'pallet', x: -16 + (i + 0.5) * BAY, y: row.face - row.open * DEPTH / 2, h: PI / 2, l: 1.2, w: 1.0, load: rr.pick(LOADS) });
      m.position.y = h; scene.add(m);
    }
    const stagePallets = G.stage.map((p) => { const m = obstacleMesh(p); scene.add(m); return { ...p, m, picked: false }; });
    const zones = G.targets.map((t) => { const z = zoneMesh({ x: t.x, y: t.y, h: t.h, l: 1.6, w: 1.7 }); z.group.visible = false; scene.add(z.group); return z; });
    // pickup ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.25, 32), new THREE.MeshBasicMaterial({ color: 0xf2c230, transparent: true, opacity: 0.9 }));
    ring.rotation.x = -PI / 2; ring.position.y = 0.05; scene.add(ring);
    // lights
    scene.add(new THREE.AmbientLight(0xffffff, 0.35));

    const fl = buildVehicle('forklift', 0xf2c230);
    scene.add(fl.group);
    const carriage = fl.group.userData.carriage;

    const st = { x: G.start.x, y: G.start.y, h: G.start.h, v: 0, steer: 0, t: 0, started: false, done: false, carry: null, task: 0, bumps: 0, bumpCd: 0, offs: [], lift: 0, cam: 0, msg: '', msgT: 0 };
    window.__S = st;
    const eng = audioLoop('forklift'), beeper = audioLoop('reverse');
    window.__F = { st, G, stagePallets, lift: () => liftToggle(), FORK_C };

    const bodyBox = () => { const c = (FL.front - FL.rear) / 2; return { x: st.x + Math.cos(st.h) * c, y: st.y + Math.sin(st.h) * c, h: st.h, l: FL.front + FL.rear, w: FL.w }; };
    const forkPt = () => [st.x + Math.cos(st.h) * FORK_C, st.y + Math.sin(st.h) * FORK_C];
    const loadBox = () => { const [x, y] = forkPt(); return { x, y, h: st.h, l: 1.2, w: 1.0 }; };

    // HUD
    const hud = document.createElement('div');
    hud.innerHTML = `<div class="hud hud-time" id="ft">0.0</div>
      <div class="hud hud-boxes"><div class="hbox"><small>PALET</small><b id="fp">1/${G.nTasks}</b></div><div class="hbox"><small>ÇARPMA</small><b id="fb">0</b></div><div class="hbox" id="fstate"><small>DURUM</small><b id="fs">AL</b></div></div>
      <div class="banner" id="fban" style="opacity:0"></div>
      <div class="hint" id="fhint">Sarı halkadaki palete git · forklift arkadan döner</div>`;
    root.appendChild(hud);
    const $ = (id) => hud.querySelector('#' + id);
    let banT = 0;
    const banner = (t, sub = '') => { $('fban').innerHTML = `${t}${sub ? `<small>${sub}</small>` : ''}`; $('fban').style.opacity = 1; banT = 1.4; };

    const ctl = createControls(root, {
      steer: 'hold',
      buttons: [
        { id: 'lift', label: 'KALDIR', key: ' e', hold: false, big: true, color: '#c99a1a', onPress: () => liftToggle() },
        { id: 'fwd', label: 'D', sub: 'İLERİ', key: 'w arrowup', color: '#3fb56b' },
        { id: 'rev', label: 'R', sub: 'GERİ', key: 's arrowdown', color: '#e5484d' },
      ],
    });
    ctx.addTopButton('Kamera', () => { st.cam = (st.cam + 1) % 2; });
    const onKey = (e) => { const k = e.key.toLowerCase(); if (k === 'c') st.cam = (st.cam + 1) % 2; if (k === 'f') ctx.restart(); };
    window.addEventListener('keydown', onKey);

    function liftToggle() {
      if (st.done) return;
      if (Math.abs(st.v) > 0.15) { banner('ÖNCE DUR'); return; }
      const [fx, fy] = forkPt();
      if (!st.carry) {
        const p = stagePallets.find((q) => !q.picked && q.task === st.task);
        if (!p) return;
        const d = Math.hypot(p.x - fx, p.y - fy);
        const ang = Math.abs(wrapAngle((st.h - p.h) * 2) / 2); // 2-way symmetric
        const ang4 = Math.min(ang, Math.abs(PI / 2 - ang));
        if (d > 0.35 || ang4 > 0.17) {
          const other = stagePallets.find((q) => !q.picked && Math.hypot(q.x - fx, q.y - fy) < 0.6);
          banner(other && other !== p ? 'SIRADAKİ BU DEĞİL' : 'HİZALA', d > 0.35 ? 'çatallar paletin ortasında olmalı' : 'paletle düz dur');
          vibrate(30); return;
        }
        p.picked = true; st.carry = p;
        if (!st.started) { st.started = true; ctx.attemptStarted(); }
        ctl.setLabel('lift', 'İNDİR');
        banner('KALDIRILDI'); vibrate(20); sfx.clank();
      } else {
        const t = G.targets[st.task];
        const lb = loadBox();
        const inside = obbCorners(lb).every(([x, y]) => pointInObb(x, y, { x: t.x, y: t.y, h: t.h, l: 1.6, w: 1.7 }));
        const ang = Math.abs(wrapAngle(st.h - t.h));
        if (!inside || ang > 0.18) { banner('BURAYA DEĞİL', 'yanıp sönen rafa düz gir'); vibrate(30); return; }
        const [lx, ly] = toLocal(lb.x, lb.y, t);
        const off = Math.hypot(lx, ly) + ang * 0.8;
        st.offs.push(off);
        const p = st.carry;
        p.x = lb.x; p.y = lb.y; p.h = st.h; p.fixed = true;
        place(p.m, p.x, p.y, p.h);
        rackPallets.push(p);
        st.carry = null; st.task++;
        ctl.setLabel('lift', 'KALDIR');
        vibrate([15, 30, 15]); sfx.thud();
        banner(off < 0.12 ? 'MÜKEMMEL' : off < 0.3 ? 'GÜZEL' : 'YERLEŞTİ', `${Math.round(off * 100)} cm sapma`);
        if (st.task >= G.nTasks) finish();
      }
    }

    function collides() {
      const bb = bodyBox();
      const boxes = [bb];
      if (st.carry) boxes.push(loadBox());
      for (const b of boxes) for (const [x, y] of obbCorners(b)) if (x < B.x0 || x > B.x1 || y < B.y0 || y > B.y1) return true;
      for (const o of G.rects) for (const b of boxes) if (obbOverlap(b, o)) return true;
      for (const p of rackPallets) {
        const shrunk = { ...p, l: p.l - 0.15, w: p.w - 0.15 };
        for (const b of boxes) if (obbOverlap(b, shrunk)) return true;
      }
      for (const p of stagePallets) {
        if (p.picked) continue;
        const shrunk = { ...p, l: p.l - 0.15, w: p.w - 0.15 };
        if (obbOverlap(bb, shrunk)) return true;
        if (st.carry && obbOverlap(loadBox(), shrunk)) return true;
      }
      return false;
    }

    // camera orbit
    let az = PI * 0.92, zoom = 1;
    const ptrs = new Map(); let pinch0 = 0, zoom0 = 1;
    const cv = stageObj.canvas;
    const pd = (e) => { ptrs.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = zoom; } };
    const pm = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 1) az -= (e.clientX - prev[0]) * 0.008;
      else { const [a, b] = [...ptrs.values()]; zoom = clamp(zoom0 * pinch0 / Math.hypot(a[0] - b[0], a[1] - b[1]), 0.5, 1.8); }
    };
    const pu = (e) => ptrs.delete(e.pointerId);
    const wh = (e) => { zoom = clamp(zoom * (1 + e.deltaY * 0.001), 0.5, 1.8); e.preventDefault(); };
    cv.addEventListener('pointerdown', pd); cv.addEventListener('pointermove', pm); cv.addEventListener('pointerup', pu); cv.addEventListener('pointercancel', pu);
    cv.addEventListener('wheel', wh, { passive: false });
    const camPos = new THREE.Vector3(); let camInit = false;
    const focus = new THREE.Vector3();

    const loop = createLoop((dt) => {
      ctl.update(dt);
      const fwd = ctl.held.fwd, rev = ctl.held.rev;
      if (!st.started && (fwd || rev)) { st.started = true; ctx.attemptStarted(); $('fhint').style.opacity = 0; }
      if (st.started && !st.done) st.t += dt;
      st.bumpCd = Math.max(0, st.bumpCd - dt);
      st.steer += (ctl.steer - st.steer) * Math.min(1, dt * 10);
      const delta = st.steer * 1.15;
      let target = 0, acc = 4.5;
      if (fwd && !rev) { target = 3.0; acc = 2.2; } else if (rev && !fwd) { target = -2.2; acc = 2.0; }
      if (st.done) target = 0;
      st.v += clamp(target - st.v, -acc * dt, acc * dt);
      const N = 4, h = dt / N;
      for (let i = 0; i < N; i++) {
        const prev = { x: st.x, y: st.y, h: st.h };
        const w = (st.v * Math.tan(delta)) / FL.wb;
        st.x += st.v * Math.cos(st.h) * h; st.y += st.v * Math.sin(st.h) * h; st.h += w * h;
        if (collides()) {
          Object.assign(st, prev);
          if (Math.abs(st.v) > 0.3 && st.bumpCd <= 0) { st.bumps++; st.bumpCd = 1; banner('ÇARPTIN', '+5 sn'); vibrate(60); sfx.bump(1); }
          st.v = 0; break;
        }
      }
      st.lift += ((st.carry ? 0.3 : 0.05) - st.lift) * Math.min(1, dt * 5);

      // visuals
      place(fl.group, st.x, st.y, st.h);
      fl.frontWheels.forEach((wl) => { wl.rotation.y = delta; });
      carriage.position.y = st.lift;
      if (st.carry) { const [x, y] = forkPt(); place(st.carry.m, x, y, st.h, st.lift + 0.02); }
      const cur = stagePallets.find((q) => !q.picked && q.task === st.task);
      ring.visible = !!cur && !st.carry;
      if (cur) { ring.position.x = cur.x; ring.position.z = cur.y; ring.scale.setScalar(1 + 0.08 * Math.sin(performance.now() / 200)); }
      zones.forEach((z, i) => { z.group.visible = i === st.task && !!st.carry; });
      if (st.carry && st.task < G.nTasks) {
        const t = G.targets[st.task];
        const lb = loadBox();
        const inside = obbCorners(lb).filter(([x, y]) => pointInObb(x, y, { x: t.x, y: t.y, h: t.h, l: 1.6, w: 1.7 })).length;
        zones[st.task].setState(inside === 4 && Math.abs(wrapAngle(st.h - t.h)) < 0.18 ? 'ok' : inside ? 'partial' : 'idle');
      }

      const goal = st.carry ? G.targets[Math.min(st.task, G.nTasks - 1)] : cur || { x: st.x, y: st.y };
      const pw = renderer.domElement.clientWidth < renderer.domElement.clientHeight;
      const gw = pw ? 0 : 0.22;
      let gx = (goal.x - st.x) * gw, gy = (goal.y - st.y) * gw;
      const gl = Math.hypot(gx, gy); if (gl > 3.5) { gx *= 3.5 / gl; gy *= 3.5 / gl; }
      const fx = st.x + gx, fy = st.y + gy;
      focus.set(fx, 0, fy);
      const dist = (st.cam === 0 ? 17 : 26) * zoom * (pw ? 1.6 : 1);
      const el = st.cam === 0 ? 1.12 : 1.42;
      const want = new THREE.Vector3(fx + Math.cos(az) * Math.cos(el) * dist, Math.sin(el) * dist, fy + Math.sin(az) * Math.cos(el) * dist);
      if (!camInit) { camPos.copy(want); camInit = true; }
      camPos.lerp(want, 1 - Math.exp(-5 * dt));
      camera.position.copy(camPos); camera.lookAt(focus);
      stageObj.followSun(fx, fy);
      renderer.render(scene, camera);

      eng.set({ rpm: Math.abs(st.v) / 3, load: (fwd || rev) && !st.done ? 0.9 : 0.15 });
      beeper.set({ active: st.v < -0.05 && !st.done });
      $('ft').textContent = fmtTime(st.t, 1);
      $('fp').textContent = `${Math.min(st.task + 1, G.nTasks)}/${G.nTasks}`;
      $('fb').textContent = st.bumps;
      $('fs').textContent = st.carry ? 'RAFA' : 'AL';
      if (banT > 0) { banT -= dt; if (banT <= 0) $('fban').style.opacity = 0; }
    });

    function finish() {
      st.done = true;
      const offPen = st.offs.reduce((a, o) => a + o * 10, 0);
      const total = st.t + st.bumps * 5 + offPen;
      ctx.finish({
        success: true,
        score: +total.toFixed(2),
        headline: fmtTime(total, 1),
        title: 'Vardiya bitti!',
        subline: `${G.name} · ${G.nTasks} palet`,
        details: [
          ['Süre', fmtTime(st.t, 1)],
          ['Çarpma', `${st.bumps} (+${st.bumps * 5} sn)`],
          ['Hizalama cezası', `+${offPen.toFixed(1)} sn`],
          ['Toplam', fmtTime(total, 1)],
        ],
        share: `🚜 ${fmtTime(total, 1)}${st.bumps ? ` · 💥${st.bumps}` : ''}\n${st.offs.map((o) => (o < 0.12 ? '🟩' : o < 0.3 ? '🟨' : '🟥')).join('')}`,
        delay: 900,
      });
    }

    return {
      destroy() {
        loop.stop(); ctl.destroy(); window.removeEventListener('keydown', onKey);
        cv.removeEventListener('wheel', wh); stageObj.dispose(); hud.remove();
      },
    };
  },
};
