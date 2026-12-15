// GERİ GERİ — daily trailer backing puzzle (Hitchle-like)
import { THREE, createStage, createLoop, buildVehicle, buildTrailer, mat } from '../js/three-kit.js';
import { createControls } from '../js/controls.js';
import { makeRng, clamp, fmtTime, wrapAngle, vibrate } from '../js/core.js';
import { sfx, loop as audioLoop } from '../js/audio.js';

import { obbOverlap, circleObb, obbCorners, pointInObb, toLocal, place, obstacleMesh, circleMesh, coneMesh, decorMesh, zoneMesh, gaugeEl } from '../js/lot-kit.js';

const TRAILERS = {
  camper: { D: 5.0, front: 3.6, rear: 2.6, w: 2.4, name: 'Karavan' },
  boat: { D: 5.4, front: 3.6, rear: 3.0, w: 2.3, name: 'Tekne römorku' },
  cargo: { D: 6.0, front: 3.4, rear: 4.6, w: 2.5, name: 'Kapalı kasa' },
  utility: { D: 3.4, front: 1.6, rear: 1.4, w: 2.0, name: 'Kısa römork' },
};
const TRUCK = { wb: 3.6, front: 4.55, rear: 1.15, w: 2.0, hitch: 1.35 };
const PI = Math.PI;
const NAMES = {
  kamp: ['Çam Altı Kamping', 'Göl Kenarı Kamp', 'Yayla Kamp Alanı', 'Meşe Koru Kamping', 'Dere Boyu Kamp'],
  tekne: ['Liman Rampası', 'Martı Koyu', 'Mavi Koy İskelesi', 'Balıkçı Barınağı', 'Fener Rampası'],
  peron: ['Lojistik Merkezi', 'Depo 7', 'Antrepo Kapısı', 'Sanayi Deposu', 'Kargo Peronu'],
  ahir: ['Değirmen Çiftliği', 'Kırmızı Ahır', 'Yayla Çiftliği', 'Ceviz Çiftliği', 'Söğüt Çiftliği'],
};
const LABEL = { kamp: 'Kamp alanı', tekne: 'Tekne rampası', peron: 'Yükleme peronu', ahir: 'Çiftlik ahırı' };
const DIFF = { kamp: 'Orta', tekne: 'Orta', peron: 'Kolay', ahir: 'Zor' };
const CAR_COLORS = [0xd9412b, 0x2f6fb5, 0xe9e5dc, 0x2b2f36, 0x3a9b5c, 0x9aa7b4, 0xe07b28];

function typeFor(seed) {
  const r = makeRng(seed ^ 0x77aa);
  return r.pick(['kamp', 'tekne', 'peron', 'ahir', 'kamp', 'tekne', 'peron']);
}

function startFrom(trailerAxleX, y, dir, D) {
  // dir: +1 heading +x, -1 heading -x, or an angle when typeof object
  const h = dir === 1 ? 0 : PI;
  const c = Math.cos(h);
  const rx = trailerAxleX + c * (TRUCK.hitch + D);
  return { x: rx, y, h, phi: h };
}

function generate(seed) {
  const r = makeRng(seed);
  const type = typeFor(seed);
  const S = { type, rects: [], circles: [], cones: [], decor: [], bounds: { x0: -70, x1: 70, y0: -45, y1: 40 }, ground: 0x8fc46a };
  S.title = r.pick(NAMES[type]);
  const rect = (o) => S.rects.push(o);
  const circ = (o) => S.circles.push(o);
  const dec = (o) => S.decor.push(o);

  if (type === 'kamp') {
    S.trailer = 'camper';
    const T = TRAILERS.camper;
    const s = r.chance(0.5) ? 1 : -1;
    const tilt = r.pick([0, 0, 0.35, -0.35]);
    const ph = -s * PI / 2 + tilt * s;       // trailer front faces road
    const ux = -Math.cos(ph), uy = -Math.sin(ph); // into the pad
    const px = Math.cos(ph + PI / 2), py = Math.sin(ph + PI / 2);
    dec({ k: 'rect', x: 0, y: 0, l: 160, w: 8, color: 0x50555c, z: 0.012 });
    dec({ k: 'line', x1: -80, y1: 0, x2: 80, y2: 0, color: 0xe9d27a, wd: 0.15 });
    for (let k = -3; k <= 3; k++) {
      const ex = k * 9.5 - (tilt ? Math.tan(tilt) * 0 : 0), ey = s * 4.2;
      const cx = ex + ux * 6.5, cy = ey + uy * 6.5;
      dec({ k: 'rect', x: cx, y: cy, l: 13, w: 5.2, h: ph, color: 0xc2b08e, z: 0.02 });
      if (k === 0) continue;
      if (r.chance(0.78)) {
        const off = r.range(0.5, 1.8);
        rect({ kind: 'camper', x: ex + ux * (off + 3.1) + px * r.range(-0.3, 0.3), y: ey + uy * (off + 3.1) + py * r.range(-0.3, 0.3), h: ph + r.range(-0.06, 0.06), l: 6.2, w: 2.4 });
        if (r.chance(0.55)) rect({ kind: 'car', color: r.pick(CAR_COLORS), x: ex + ux * (off + 9.8) + px * r.range(-0.5, 0.5), y: ey + uy * (off + 9.8), h: ph + PI + r.range(-0.1, 0.1), l: 4.65, w: 1.85 });
      }
      if (r.chance(0.6)) rect({ kind: 'table', x: ex + ux * 8 + px * 3.6 * (k > 0 ? -1 : 1), y: ey + uy * 8 + py * 3.6 * (k > 0 ? -1 : 1), h: ph, l: 1.8, w: 1.6 });
    }
    // trees between pads
    for (let k = -3; k <= 3; k++) {
      const ex = k * 9.5 + 4.75, ey = s * 4.2;
      if (r.chance(0.7)) circ({ kind: 'tree', x: ex + ux * r.range(3, 11), y: ey + uy * r.range(3, 11), r: 0.5 });
    }
    // other side of road: trees and rocks that limit the swing
    for (let x = -60; x < 60; x += r.range(5, 9)) {
      const d = 4 + r.range(3.2, 8);
      circ({ kind: r.chance(0.75) ? 'tree' : 'rock', x: x + r.range(-1, 1), y: -s * d, r: r.range(0.45, 0.8) });
    }
    const zl = 6.2 + 1.0, zw = T.w + r.range(0.9, 1.4);
    const zd = 0.9 + zl / 2 + r.range(0, 1.4);
    S.zone = { x: ux * zd, y: s * 4.2 + uy * zd, h: ph, l: zl, w: zw };
    S.cones.push({ x: px * 3.1 + ux * 0.4, y: s * 4.2 + py * 3.1 + uy * 0.4 }, { x: -px * 3.1 + ux * 0.4, y: s * 4.2 - py * 3.1 + uy * 0.4 });
    const dir = r.chance(0.5) ? 1 : -1;
    S.start = startFrom(dir * r.range(2.5, 8), -s * r.range(0.6, 2), dir, T.D);
    S.bounds = { x0: -75, x1: 75, y0: -30, y1: 30 };
    S.ground = 0x86bd62;
  } else if (type === 'tekne') {
    S.trailer = 'boat';
    const T = TRAILERS.boat;
    S.ground = 0x8fc46a;
    dec({ k: 'rect', x: 0, y: 45, l: 220, w: 90, color: 0x3d8fc4, z: 0.03 });   // water
    dec({ k: 'rect', x: 0, y: 1.2, l: 220, w: 2.5, color: 0xd9c9a0, z: 0.02 }); // sand strip
    dec({ k: 'rect', x: 0, y: -25, l: 76, w: 46, color: 0x55595f, z: 0.012 });  // lot
    dec({ k: 'rect', x: 0, y: -2, l: 5.4, w: 30, color: 0xa7a39a, z: 0.04 });   // ramp
    for (let y = -16; y < 13; y += 1.2) dec({ k: 'line', x1: -2.5, y1: y, x2: 2.5, y2: y, color: 0x8f8b82, wd: 0.12, z: 0.045 });
    for (const sx of [-1, 1]) rect({ kind: 'dock', x: sx * 3.75, y: 8.5, h: PI / 2, l: 15, w: 1.7 });
    rect({ kind: 'water', x: 0, y: 43, l: 200, w: 80, h: 0, truckOnly: true });
    // lot stripes and parked rigs
    for (let i = -6; i <= 6; i++) {
      const x = i * 5.2;
      dec({ k: 'line', x1: x, y1: -48, x2: x, y2: -40, color: 0xffffff, wd: 0.15 });
      if (Math.abs(i) > 0 && r.chance(0.55)) {
        rect({ kind: 'truck', color: r.pick(CAR_COLORS), x: x + 2.6, y: -44.5, h: r.chance(0.5) ? PI / 2 : -PI / 2, l: 5.7, w: 2.0 });
      }
    }
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 3; k++) if (r.chance(0.6)) rect({ kind: 'car', color: r.pick(CAR_COLORS), x: sx * 35, y: -12 - k * 6.5, h: 0, l: 4.65, w: 1.85 });
      circ({ kind: 'light', x: sx * r.range(9, 16), y: -8, r: 0.2 });
    }
    rect({ kind: 'boat', x: r.pick([-1, 1]) * r.range(14, 22), y: -5.5, h: r.range(-0.2, 0.2), l: 6.6, w: 2.3 });
    S.cones.push({ x: -3.3, y: -15.5 }, { x: 3.3, y: -15.5 });
    const zl = 6.6 + 1.0;
    S.zone = { x: 0, y: r.range(3.6, 5.2), h: -PI / 2, l: zl, w: 3.4 };
    if (r.chance(0.7)) {
      const dir = r.chance(0.5) ? 1 : -1;
      S.start = startFrom(dir * r.range(2, 9), -r.range(24, 29), dir, T.D);
    } else {
      const x = r.range(-6, 6);
      S.start = { x, y: -26 - (TRUCK.hitch + T.D), h: -PI / 2 + r.range(-0.25, 0.25), phi: null };
    }
    S.bounds = { x0: -40, x1: 40, y0: -50, y1: 30 };
  } else if (type === 'peron') {
    S.trailer = 'cargo';
    const T = TRAILERS.cargo;
    S.ground = 0x7fae5a;
    dec({ k: 'rect', x: 0, y: -21, l: 86, w: 44, color: 0x5a5e64, z: 0.012 });
    rect({ kind: 'wall', x: 0, y: 10.4, h: 0, l: 86, w: 20, height: 7, color: 0xcfd3d6 });
    const doors = 9, gap = 4.7;
    const j = r.int(2, 6);
    for (let i = 0; i < doors; i++) {
      const x = (i - (doors - 1) / 2) * gap;
      dec({ k: 'box', x, y: 0.3, l: 3.2, w: 0.2, hgt: 3.6, color: i === j ? 0x23303d : 0x6d7680 });
      dec({ k: 'box', x: x - 1.85, y: 0.15, l: 0.4, w: 0.5, hgt: 1.2, color: 0x1d1f22 });
      dec({ k: 'box', x: x + 1.85, y: 0.15, l: 0.4, w: 0.5, hgt: 1.2, color: 0x1d1f22 });
      dec({ k: 'line', x1: x - gap / 2, y1: 0, x2: x - gap / 2, y2: -12, color: 0xf2c230, wd: 0.18 });
      if (i !== j && (Math.abs(i - j) === 1 ? r.chance(0.8) : r.chance(0.5))) {
        rect({ kind: 'cargo', x: x + r.range(-0.25, 0.25), y: -0.35 - 4, h: -PI / 2 + r.range(-0.04, 0.04), l: 8, w: 2.5 });
      }
    }
    const xj = (j - (doors - 1) / 2) * gap;
    rect({ kind: 'wall', x: 0, y: -41.5, h: 0, l: 86, w: 0.4, height: 1.3, color: 0x8a6a45 });
    for (let x = -38; x < 38; x += r.range(5, 8)) if (r.chance(0.55)) rect({ kind: 'car', color: r.pick(CAR_COLORS), x, y: -38.4, h: r.chance(0.5) ? PI / 2 : -PI / 2, l: 4.65, w: 1.85 });
    for (const sx of [-1, 1]) circ({ kind: 'light', x: sx * r.range(8, 20), y: -28, r: 0.22 });
    S.zone = { x: xj, y: -0.35 - 4.5, h: -PI / 2, l: 9, w: 3.3 };
    const dir = r.chance(0.5) ? 1 : -1;
    S.start = startFrom(xj + dir * r.range(5, 13), -r.range(18, 22), dir, T.D);
    S.bounds = { x0: -43, x1: 43, y0: -41, y1: 0.4 };
  } else {
    S.trailer = 'utility';
    const T = TRAILERS.utility;
    S.ground = 0x9cbf63;
    dec({ k: 'rect', x: 0, y: -15, l: 74, w: 42, color: 0xa88a62, z: 0.012 });
    const dw = r.range(3.2, 3.7);
    const dx = r.range(-3, 3);
    const W = 14, Lb = 12, y0 = 3; // barn south wall at y=y0
    const wallC = 0xa63a2e, H = 4.2;
    const leftLen = dx - dw / 2 - (-W / 2), rightLen = W / 2 - (dx + dw / 2);
    rect({ kind: 'wall', x: -W / 2 + leftLen / 2, y: y0, h: 0, l: leftLen, w: 0.4, height: H, color: wallC });
    rect({ kind: 'wall', x: W / 2 - rightLen / 2, y: y0, h: 0, l: rightLen, w: 0.4, height: H, color: wallC });
    rect({ kind: 'wall', x: -W / 2, y: y0 + Lb / 2, h: 0, l: 0.4, w: Lb, height: H, color: wallC });
    rect({ kind: 'wall', x: W / 2, y: y0 + Lb / 2, h: 0, l: 0.4, w: Lb, height: H, color: wallC });
    rect({ kind: 'wall', x: 0, y: y0 + Lb, h: 0, l: W + 0.4, w: 0.4, height: H, color: wallC });
    dec({ k: 'rect', x: 0, y: y0 + Lb / 2, l: W, w: Lb, color: 0x8d8a84, z: 0.02 });
    dec({ k: 'box', x: dx, y: y0, l: dw + 0.8, w: 0.5, hgt: 0.6, z: H - 0.6, color: 0xf4f1ea });
    // hay inside
    rect({ kind: 'bale', x: -W / 2 + 1.4, y: y0 + Lb - 2, h: 0, l: 2.2, w: 3.6 });
    rect({ kind: 'bale', x: W / 2 - 1.4, y: y0 + Lb - 2.5, h: 0, l: 2.2, w: 4.2 });
    // yard
    for (let x = -36; x <= 36; x += 3) circ({ kind: 'post', x, y: -36, r: 0.15 });
    for (let y = -36; y <= 2; y += 3) { circ({ kind: 'post', x: -36, y, r: 0.15 }); circ({ kind: 'post', x: 36, y, r: 0.15 }); }
    for (let k = 0; k < 5; k++) {
      const x = r.range(-30, 30), y = r.range(-32, -22);
      rect({ kind: 'bale', x, y, h: r.range(0, PI), l: 2.2, w: 1.2 });
    }
    rect({ kind: 'truck', color: 0x3a9b5c, x: r.pick([-1, 1]) * r.range(14, 24), y: r.range(-4, 0), h: r.range(-0.4, 0.4), l: 5.7, w: 2.0 });
    for (let k = 0; k < 4; k++) circ({ kind: 'barrel', x: r.pick([-1, 1]) * r.range(9, 12), y: r.range(-3, 1.5), r: 0.4 });
    for (let k = 0; k < 6; k++) circ({ kind: 'tree', x: r.pick([-1, 1]) * r.range(26, 33), y: r.range(-30, -2), r: 0.55 });
    S.cones.push({ x: dx - dw / 2 - 0.9, y: y0 - 1.2 }, { x: dx + dw / 2 + 0.9, y: y0 - 1.2 });
    const zl = 3.0 + 1.1;
    S.zone = { x: dx, y: y0 + 0.6 + zl / 2 + r.range(0.3, 1.5), h: -PI / 2, l: zl, w: T.w + 0.7 };
    const dir = r.chance(0.5) ? 1 : -1;
    S.start = startFrom(dx + dir * r.range(1.5, 6), -r.range(11, 15), dir, T.D);
    S.bounds = { x0: -35.6, x1: 35.6, y0: -35.6, y1: y0 + Lb };
  }
  if (S.start.phi == null) S.start.phi = S.start.h;
  return S;
}

export default {
  id: 'gerigeri',
  name: 'Geri Geri',
  tagline: 'Römorku geri geri park et. Herkes yapabildiğini sanır.',
  color: '#d9412b',
  better: 'lower',
  dailyMode: 'best',
  cta: 'Geri geri yanaş',
  icon: `<svg viewBox="0 0 64 64"><rect x="6" y="22" width="22" height="16" rx="3" fill="#fff"/><rect x="10" y="25" width="8" height="6" fill="#1b2430"/><rect x="30" y="30" width="6" height="3" fill="#1b2430"/><rect x="36" y="16" width="22" height="22" rx="2" fill="#f4f1ea" stroke="#1b2430" stroke-width="2"/><rect x="40" y="21" width="9" height="6" fill="#2f7fb4"/><circle cx="14" cy="42" r="5" fill="#1b2430"/><circle cx="24" cy="42" r="5" fill="#1b2430"/><circle cx="47" cy="42" r="5" fill="#1b2430"/><path d="M10 54 H54 M48 50 L54 54 L48 58" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  keys: [['W ↑', 'İLERİ'], ['S ↓', 'GERİ'], ['A D', 'DİREKSİYON'], ['SPACE', 'FREN'], ['C', 'KAMERA'], ['F', 'YENİDEN']],
  howTo: [
    'Römoku beyaz çerçeveli alana geri geri sok. Römorkun önü oktaki yöne bakmalı.',
    'Römork tamamen alanın içine girip durunca park biter. Alan yeşil olur.',
    'Direksiyon: ◀ ▶ (ya da A/D) basılı tuttukça döner, bırakınca kendiliğinden düzelir.',
    'Geri giderken römork, direksiyonu çevirdiğin tarafın tersine döner, kısa basışlarla düzelt.',
    'Römork en fazla 30 cm taşabilir, açısı 15° içinde olmalı. Alan yeşile dönünce tuşları bırak, park biter.',
    'Direksiyon çevirmek ceza değildir. Ceza süreleri: geri gittikten sonra 1,5 m\'den fazla ileri çekmek +3 sn, devrilen koni +5 sn, çarpma +10 sn, makas (römork kırılması) +10 sn.',
    'Parmağını ekranda sürükleyerek kamerayı çevirebilirsin. İstediğin kadar dene, en iyi sonucun sayılır.',
  ],
  scenario(seed) {
    const type = typeFor(seed);
    const S = generate(seed);
    return { title: S.title, subtitle: `${LABEL[type]} · ${TRAILERS[S.trailer].name} · ${DIFF[type]}` };
  },

  create(root, ctx) {
    const SC = generate(ctx.seed);
    const TR = TRAILERS[SC.trailer];
    const quality = ctx.settings.quality || 'high';
    const stage = createStage(root, { quality, bg: 0xa9d3e3, fov: 50 });
    const { scene, camera, renderer } = stage;

    // ground & world
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat(SC.ground));
    ground.rotation.x = -PI / 2; ground.receiveShadow = true; scene.add(ground);
    SC.decor.forEach((d) => scene.add(decorMesh(d)));
    SC.rects.forEach((o) => scene.add(obstacleMesh(o)));
    SC.circles.forEach((c) => scene.add(circleMesh(c)));
    const coneObjs = SC.cones.map((c) => { const m = coneMesh(c); scene.add(m); return { ...c, m, down: false, r: 0.3 }; });
    const zone = zoneMesh(SC.zone);
    scene.add(zone.group);

    const truck = buildVehicle('pickup', 0xc8372d);
    const trailer = buildTrailer(SC.trailer);
    scene.add(truck.group, trailer.group);

    const st = {
      x: SC.start.x, y: SC.start.y, h: SC.start.h, phi: SC.start.phi, v: 0, steer: 0,
      t: 0, started: false, done: false, pullups: 0, cones: 0, bumps: 0, knifes: 0,
      wentBack: false, fwdDist: 0, knifeOn: false, bumpCd: 0, still: 0, cam: 0,
    };
    const eng = audioLoop('truck'), beeper = audioLoop('reverse');
    window.__S = st; window.__SC = SC; window.__GG = { collides: () => collides() };
    const hitchPt = () => [st.x - Math.cos(st.h) * TRUCK.hitch, st.y - Math.sin(st.h) * TRUCK.hitch];
    const trailerAxle = () => { const [hx, hy] = hitchPt(); return [hx - Math.cos(st.phi) * TR.D, hy - Math.sin(st.phi) * TR.D]; };
    const truckBox = () => {
      const c = (TRUCK.front - TRUCK.rear) / 2;
      return { x: st.x + Math.cos(st.h) * c, y: st.y + Math.sin(st.h) * c, h: st.h, l: TRUCK.front + TRUCK.rear, w: TRUCK.w };
    };
    const trailerBox = () => {
      const [ax, ay] = trailerAxle();
      const c = (TR.front - TR.rear) / 2;
      return { x: ax + Math.cos(st.phi) * c, y: ay + Math.sin(st.phi) * c, h: st.phi, l: TR.front + TR.rear, w: TR.w };
    };

    // ----- HUD -----
    const hud = document.createElement('div');
    hud.innerHTML = `
      <div class="hud hud-time" id="gt">0.00</div>
      <div class="hud hud-boxes" id="gboxes">
        <div class="hbox"><small>İLERİ ÇEKME</small><b id="gp">0</b></div>
        <div class="hbox"><small>KONİ</small><b id="gc">0</b></div>
        <div class="hbox"><small>ÇARPMA</small><b id="gb">0</b></div>
      </div>
      <div class="banner" id="gban" style="opacity:0"></div>
      <div class="hint" id="ghint">◀ ▶ basılı tuttukça direksiyon döner · <b>R</b> ile geri git</div>`;
    root.appendChild(hud);
    const $ = (id) => hud.querySelector('#' + id);
    const gauge = gaugeEl('BAĞLANTI');
    $('gboxes').appendChild(gauge.el);
    let banT = 0;
    const banner = (t, sub = '') => { $('gban').innerHTML = `${t}${sub ? `<small>${sub}</small>` : ''}`; $('gban').style.opacity = 1; banT = 1.5; };

    const ctl = createControls(root, {
      steer: 'hold', steerRate: 1.0,
      buttons: [
        { id: 'rev', label: 'R', sub: 'GERİ', key: 's arrowdown', big: true, color: '#e5484d' },
        { id: 'fwd', label: 'D', sub: 'İLERİ', key: 'w arrowup', color: '#3fb56b' },
        { id: 'hb', label: 'HB', sub: 'FREN', key: ' ', color: '#2d3f54' },
      ],
    });
    ctx.addTopButton('Kamera', () => { st.cam = (st.cam + 1) % 3; });
    const onKey = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'c') st.cam = (st.cam + 1) % 3;
      if (k === 'f' || k === 'backspace') ctx.restart();
    };
    window.addEventListener('keydown', onKey);

    // camera orbit (drag to rotate, pinch/wheel to zoom)
    const rig0 = truckBox();
    let az = Math.atan2(rig0.y - SC.zone.y, rig0.x - SC.zone.x); // camera sits on the side of the rig, looking at zone
    let zoom = 1;
    const ptrs = new Map();
    let pinch0 = 0, zoom0 = 1;
    const cv = stage.canvas;
    const pd = (e) => { ptrs.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = zoom; } };
    const pm = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      const prev = ptrs.get(e.pointerId);
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 1) az -= (e.clientX - prev[0]) * 0.008;
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom = clamp(zoom0 * (pinch0 / d), 0.5, 1.8); }
    };
    const pu = (e) => ptrs.delete(e.pointerId);
    const wh = (e) => { zoom = clamp(zoom * (1 + e.deltaY * 0.001), 0.5, 1.8); e.preventDefault(); };
    cv.addEventListener('pointerdown', pd); cv.addEventListener('pointermove', pm);
    cv.addEventListener('pointerup', pu); cv.addEventListener('pointercancel', pu);
    cv.addEventListener('wheel', wh, { passive: false });

    const focus = new THREE.Vector3();
    const camPos = new THREE.Vector3();
    let camInit = false;

    function collides() {
      const tb = truckBox(), rb = trailerBox();
      const { x0, x1, y0, y1 } = SC.bounds;
      for (const b of [tb, rb]) for (const [x, y] of obbCorners(b)) if (x < x0 || x > x1 || y < y0 || y > y1) return true;
      for (const o of SC.rects) {
        if (obbOverlap(tb, o)) return true;
        if (!o.truckOnly && obbOverlap(rb, o)) return true;
      }
      for (const c of SC.circles) if (circleObb(c.x, c.y, c.r, tb) || circleObb(c.x, c.y, c.r, rb)) return true;
      return false;
    }

    const loop = createLoop((dt) => {
      ctl.update(dt);
      const fwd = ctl.held.fwd, rev = ctl.held.rev, hb = ctl.held.hb;
      if (!st.started && !st.done && (fwd || rev)) { st.started = true; ctx.attemptStarted(); $('ghint').style.opacity = 0; }
      if (st.started && !st.done) st.t += dt;
      st.bumpCd = Math.max(0, st.bumpCd - dt);

      // steering follows wheel quickly (it's a real wheel)
      st.steer += (ctl.steer - st.steer) * Math.min(1, dt * 12);
      const delta = st.steer * 0.62;

      // speed
      if (!st.done) {
        let target = 0, acc = 5;
        if (fwd && !rev) { target = 3.6; acc = 2.6; }
        else if (rev && !fwd) { target = -2.3; acc = 2.2; }
        if (hb) { target = 0; acc = 12; }
        if (Math.sign(target) !== Math.sign(st.v) && st.v !== 0) acc = Math.max(acc, 6);
        const dv = target - st.v;
        st.v += clamp(dv, -acc * dt, acc * dt);
      } else st.v *= Math.exp(-8 * dt);

      // pull-up counting
      // a pull-up counts only after reversing AND then really driving forward (≥ 1.5 m);
      // small forward nudges to straighten up are free
      if (st.v < -0.3) { st.wentBack = true; st.fwdDist = 0; }
      if (st.v > 0 && st.wentBack) {
        st.fwdDist += st.v * dt;
        if (st.fwdDist >= 1.5) { st.wentBack = false; st.pullups++; banner('İLERİ ÇEKME', '+3 sn'); sfx.chirp(); }
      }

      // integrate with substeps
      const N = 4, h = dt / N;
      for (let i = 0; i < N; i++) {
        const prev = { x: st.x, y: st.y, h: st.h, phi: st.phi };
        const v = st.v;
        const w = (v * Math.tan(delta)) / TRUCK.wb;
        const c = Math.cos(st.h), s = Math.sin(st.h);
        // hitch point = P - hitch * f; dH/dt = v f - hitch * w * f_perp
        const hvx = v * c + TRUCK.hitch * w * s;
        const hvy = v * s - TRUCK.hitch * w * c;
        const pphi = (hvx * -Math.sin(st.phi) + hvy * Math.cos(st.phi)) / TR.D;
        st.x += v * c * h; st.y += v * s * h; st.h += w * h; st.phi += pphi * h;
        // jackknife limit
        const gamma = wrapAngle(st.h - st.phi);
        const LIM = 1.25;
        if (Math.abs(gamma) > LIM) {
          st.phi = st.h - Math.sign(gamma) * LIM;
          if (st.v < 0) st.v = 0;
          if (!st.knifeOn) { st.knifeOn = true; st.knifes++; banner('MAKAS!', '+10 sn · ileri çek'); vibrate(80); sfx.clank(); }
        } else if (Math.abs(gamma) < 1.0) st.knifeOn = false;
        if (collides()) {
          Object.assign(st, prev);
          if (Math.abs(st.v) > 0.25 && st.bumpCd <= 0) { st.bumps++; st.bumpCd = 1; banner('ÇARPTIN', '+10 sn'); vibrate(60); sfx.bump(1); }
          st.v = 0;
          break;
        }
      }
      // cones
      const tb = truckBox(), rb = trailerBox();
      for (const cn of coneObjs) {
        if (cn.down) continue;
        if (circleObb(cn.x, cn.y, cn.r, tb) || circleObb(cn.x, cn.y, cn.r, rb)) {
          cn.down = true; st.cones++; banner('KONİ', '+5 sn'); vibrate(30); sfx.cone();
          const dirA = Math.atan2(cn.y - tb.y, cn.x - tb.x);
          cn.m.rotation.set(0, -dirA, 0);
          cn.m.children.forEach((ch) => { ch.rotation.z = -PI / 2.2; ch.position.y = 0.25; });
          cn.m.position.x += Math.cos(dirA) * 0.5; cn.m.position.z += Math.sin(dirA) * 0.5;
        }
      }

      // zone check
      const corners = obbCorners(rb);
      const inside = corners.filter(([x, y]) => pointInObb(x, y, SC.zone)).length;
      const angErr = Math.abs(wrapAngle(st.phi - SC.zone.h));
      // forgiving finish: corners may stick out 30 cm, angle up to 15°
      const insideSoft = corners.filter(([x, y]) => pointInObb(x, y, SC.zone, 0.3)).length;
      const valid = insideSoft === 4 && angErr < 0.26;
      zone.setState(valid ? 'ok' : inside > 0 ? 'partial' : 'idle');
      if (valid && Math.abs(st.v) < 0.08 && st.started && !st.done) {
        st.still += dt;
        if (st.still > 0.5) finish(rb, angErr);
      } else st.still = 0;
      // tell the player what is missing once the trailer is near the spot
      if (st.started && !st.done && inside > 0) {
        const [lx] = toLocal(rb.x, rb.y, SC.zone);
        let tip;
        if (valid) tip = Math.abs(st.v) < 0.08 ? 'Park ediliyor…' : '<b>Dur</b>: tuşları bırak, park bitsin';
        else if (angErr >= 0.26) tip = `Römork eğri: ${Math.round(angErr * 180 / PI)}° (en fazla 15°)`;
        else if (lx > 0.3) tip = 'Biraz daha <b>geri</b>';
        else if (lx < -0.3) tip = 'Çok girdin, biraz <b>ileri</b>';
        else tip = 'Römorku alanın ortasına kaydır';
        $('ghint').innerHTML = tip; $('ghint').style.opacity = 1;
      } else if (st.started) $('ghint').style.opacity = 0;

      // ----- render -----
      place(truck.group, st.x, st.y, st.h);
      const [ax, ay] = trailerAxle();
      place(trailer.group, ax, ay, st.phi);
      truck.frontWheels.forEach((wl) => { wl.rotation.y = -delta; });
      const spin = st.v * dt / 0.42;
      truck.allWheels.forEach((wl) => wl.children.forEach((c2) => { c2.rotation.y += spin; }));
      trailer.wheels.forEach((wl) => wl.children.forEach((c2) => { c2.rotation.y += spin; }));

      const mid = [(tb.x + rb.x) / 2, (tb.y + rb.y) / 2];
      const fx = mid[0] * 0.62 + SC.zone.x * 0.38, fy = mid[1] * 0.62 + SC.zone.y * 0.38;
      focus.set(fx, 0, fy);
      let want;
      if (st.cam === 2) {
        // rear camera from truck cab looking back at the trailer
        const cxp = st.x + Math.cos(st.h) * 2.6, cyp = st.y + Math.sin(st.h) * 2.6;
        want = new THREE.Vector3(cxp, 4.4, cyp);
        camPos.copy(want);
        camera.position.copy(camPos);
        camera.lookAt(rb.x - Math.cos(st.phi) * 5, 0, rb.y - Math.sin(st.phi) * 5);
      } else {
        const spread = Math.hypot(tb.x - SC.zone.x, tb.y - SC.zone.y);
        const pw = renderer.domElement.clientWidth < renderer.domElement.clientHeight;
        const dist = (st.cam === 0 ? 30 : 36) * zoom * clamp(0.85 + spread / 45, 0.9, 1.6) * (pw ? 1.3 : 1);
        const el = st.cam === 0 ? 1.0 : 1.45;
        want = new THREE.Vector3(fx + Math.cos(az) * Math.cos(el) * dist, Math.sin(el) * dist, fy + Math.sin(az) * Math.cos(el) * dist);
        if (!camInit) { camPos.copy(want); camInit = true; }
        camPos.lerp(want, 1 - Math.exp(-5 * dt));
        camera.position.copy(camPos);
        camera.lookAt(focus);
      }
      stage.followSun(fx, fy);
      renderer.render(scene, camera);

      eng.set({ rpm: Math.abs(st.v) / 3.6, load: (fwd || rev) && !st.done ? 0.9 : 0.15 });
      beeper.set({ active: st.v < -0.05 && !st.done });
      $('gt').textContent = fmtTime(st.t, 1);
      $('gp').textContent = st.pullups;
      $('gc').textContent = st.cones;
      $('gb').textContent = st.bumps + st.knifes;
      gauge.set(-wrapAngle(st.h - st.phi));
      if (banT > 0) { banT -= dt; if (banT <= 0) $('gban').style.opacity = 0; }
    });

    function finish(rb, angErr) {
      st.done = true;
      const [lx, ly] = toLocal(rb.x, rb.y, SC.zone);
      const lat = Math.abs(ly);
      const acc = Math.round(clamp(100 - lat * 70 - (angErr * 180 / PI) * 3.5 - Math.max(0, Math.abs(lx) - 0.6) * 25, 0, 100));
      const pen = st.pullups * 3 + st.cones * 5 + st.bumps * 10 + st.knifes * 10;
      const total = st.t + pen;
      banner('PARK TAMAM!', `${acc}% isabet`);
      vibrate([20, 40, 20]);
      ctx.finish({
        success: true,
        score: +total.toFixed(2),
        headline: fmtTime(total, 1),
        title: 'Park tamam!',
        subline: `${SC.title} · ${acc}% isabet`,
        details: [
          ['Sürüş süresi', fmtTime(st.t, 1)],
          ['İleri çekme', `${st.pullups} (+${st.pullups * 3} sn)`],
          ['Koni', `${st.cones} (+${st.cones * 5} sn)`],
          ['Çarpma', `${st.bumps} (+${st.bumps * 10} sn)`],
          ['Makas', `${st.knifes} (+${st.knifes * 10} sn)`],
          ['İsabet', `${acc}%`],
          ['Toplam', fmtTime(total, 1)],
        ],
        share: `🚙 ${fmtTime(total, 1)} · 🎯 ${acc}%\n↩️${st.pullups} 🔺${st.cones} 💥${st.bumps + st.knifes}`,
        delay: 1100,
      });
    }

    return {
      destroy() {
        loop.stop(); ctl.destroy(); window.removeEventListener('keydown', onKey);
        cv.removeEventListener('wheel', wh);
        stage.dispose(); hud.remove();
      },
    };
  },
};
