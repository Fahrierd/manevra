// VİRAJ — daily generated point-to-point time trial (Swervle-like)
import { THREE, createStage, createLoop, buildVehicle, tree, mat, box } from '../js/three-kit.js';
import { createControls } from '../js/controls.js';
import { makeRng, clamp, fmtTime, wrapAngle, vibrate } from '../js/core.js';
import { sfx, loop as audioLoop } from '../js/audio.js';


const THEMES = {
  sahil: { name: 'Sahil', ground: 0x8fc46a, sky: 0x9fd3e6, tree: 0x3f8f4a, mount: 0x6f9a7a, surf: { asfalt: 0.7, toprak: 0.3, buz: 0 }, trees: 0.6 },
  orman: { name: 'Orman', ground: 0x5f9a4c, sky: 0xa9cfd8, tree: 0x2f6e3a, mount: 0x4d6e5a, surf: { asfalt: 0.45, toprak: 0.55, buz: 0 }, trees: 1.3 },
  kis: { name: 'Kış', ground: 0xf2f5f7, sky: 0xc9dbe6, tree: 0x36604a, mount: 0xb7c7d4, surf: { asfalt: 0.45, toprak: 0.15, buz: 0.4 }, trees: 0.8 },
  kanyon: { name: 'Kanyon', ground: 0xd8a46a, sky: 0xf0c9a0, tree: 0x7b8f3a, mount: 0xb86a3e, surf: { asfalt: 0.5, toprak: 0.45, buz: 0.05 }, trees: 0.25 },
};
const PLACES = ['Kayalı Koy', 'Çamlık Geçidi', 'Buzlu Tepe', 'Kızıl Kanyon', 'Sarp Virajlar', 'Rüzgarlı Burun', 'Eğri Dere', 'Yamaç Yolu', 'Fener Burnu', 'Taşlı Sırt', 'Kartal Yokuşu', 'Ayazlı Geçit', 'Bakır Vadi', 'Sisli Orman', 'Kum Tepeleri', 'Yel Değirmeni'];
const SURF = {
  asfalt: { color: 0x3b3f45, grip: 9, lat: 16, vmax: 1, label: 'Asfalt' },
  toprak: { color: 0x9a7650, grip: 4.2, lat: 11, vmax: 0.9, label: 'Toprak' },
  buz: { color: 0x8fc3e0, grip: 1.6, lat: 6.5, vmax: 0.95, label: 'Buz' },
  cim: { grip: 4.5, lat: 9, vmax: 0.55 },
};
const ROAD_W = 12;
const STEP = 2; // sample spacing (m)

function themeFor(seed) {
  const r = makeRng(seed ^ 0x51ed);
  const key = r.pick(Object.keys(THEMES));
  return { key, ...THEMES[key], place: r.pick(PLACES) };
}

function generate(seed) {
  const r = makeRng(seed);
  const theme = themeFor(seed);
  let pts;
  for (let attempt = 0; attempt < 80; attempt++) {
    // control points via heading random walk
    const cps = [[0, 0]];
    let h = 0, x = 0, y = 0;
    const n = 13 + r.int(0, 3);
    for (let i = 0; i < n; i++) {
      const hairpin = i > 1 && r.chance(0.18);
      h += hairpin ? r.pick([-1, 1]) * r.range(1.3, 1.9) : r.range(-0.9, 0.9);
      const len = hairpin ? r.range(55, 80) : r.range(85, 150);
      x += Math.cos(h) * len; y += Math.sin(h) * len;
      cps.push([x, y]);
    }
    // straight start
    cps.unshift([-60, 0]);
    pts = catmull(cps, STEP);
    if (selfClear(pts, ROAD_W * 2.6)) break;
  }
  // derived data
  const N = pts.length;
  const tang = [], norm = [], dist = [0];
  for (let i = 0; i < N; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    tang.push([dx / l, dy / l]);
    norm.push([-dy / l, dx / l]);
    if (i) dist.push(dist[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  // surfaces in sections
  const surf = new Array(N).fill('asfalt');
  let i = 110;
  while (i < N) {
    const len = r.int(60, 130);
    const w = theme.surf;
    const roll = r();
    const s = roll < w.asfalt ? 'asfalt' : roll < w.asfalt + w.toprak ? 'toprak' : 'buz';
    for (let k = i; k < Math.min(N, i + len); k++) surf[k] = s;
    i += len;
  }
  // checkpoints ~ every 280m
  const total = dist[N - 1];
  const nCp = Math.max(3, Math.round(total / 300));
  const cps = [];
  for (let c = 1; c <= nCp; c++) {
    const target = (total * c) / nCp;
    let k = dist.findIndex((d) => d >= target);
    if (k < 0 || c === nCp) k = N - 4;
    cps.push(k);
  }
  // ramps on straight-ish bits
  const ramps = [];
  const nR = r.int(1, 3);
  for (let t = 0; t < 60 && ramps.length < nR; t++) {
    const k = r.int(80, N - 60);
    let straight = true;
    for (let j = k - 6; j < k + 30; j++) {
      const d = Math.abs(wrapAngle(Math.atan2(tang[j][1], tang[j][0]) - Math.atan2(tang[k][1], tang[k][0])));
      if (d > 0.12) { straight = false; break; }
    }
    if (!straight) continue;
    if (ramps.some((rk) => Math.abs(rk - k) < 60)) continue;
    if (cps.some((ck) => Math.abs(ck - k) < 10)) continue;
    ramps.push(k);
  }
  return { r, theme, pts, tang, norm, dist, surf, cps, ramps, total, N };
}

function catmull(cps, step) {
  const out = [];
  const P = (i) => cps[clamp(i, 0, cps.length - 1)];
  for (let i = 0; i < cps.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(2, Math.ceil(segLen / (step * 0.5)));
    for (let j = 0; j < n; j++) {
      const t = j / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(cps[cps.length - 1]);
  // resample evenly
  const res = [out[0]];
  let acc = 0;
  for (let i = 1; i < out.length; i++) {
    const a = res[res.length - 1];
    const b = out[i];
    let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    acc = d;
    if (acc >= step) {
      const t = step / d;
      res.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      i--;
    }
  }
  return res;
}
function selfClear(pts, minD) {
  const skip = Math.ceil((minD * 3) / STEP);
  const cell = minD;
  const grid = new Map();
  const key = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  for (let i = 0; i < pts.length; i += 2) {
    const [x, y] = pts[i];
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const list = grid.get(`${cx + dx},${cy + dy}`);
      if (!list) continue;
      for (const j of list) {
        if (i - j > skip && Math.hypot(pts[j][0] - x, pts[j][1] - y) < minD) return false;
      }
    }
    const k = key(x, y);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }
  return true;
}

export default {
  id: 'viraj',
  name: 'Viraj',
  tagline: 'Her gün yeni bir parkur. Kontrol noktalarından geç, en hızlı zamanı yap.',
  color: '#e8a21a',
  better: 'lower',
  dailyMode: 'best',
  cta: 'Yarışa başla',
  icon: `<svg viewBox="0 0 64 64"><path d="M8 52 C 20 52, 18 30, 32 30 S 44 12, 56 12" fill="none" stroke="#1b2430" stroke-width="10" stroke-linecap="round"/><path d="M8 52 C 20 52, 18 30, 32 30 S 44 12, 56 12" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="4 4"/><rect x="40" y="38" width="16" height="10" rx="2" fill="#fff"/><rect x="40" y="38" width="4" height="5" fill="#1b2430"/><rect x="48" y="38" width="4" height="5" fill="#1b2430"/><rect x="44" y="43" width="4" height="5" fill="#1b2430"/><rect x="52" y="43" width="4" height="5" fill="#1b2430"/></svg>`,
  keys: [['W ↑', 'GAZ'], ['S ↓', 'FREN/GERİ'], ['A D', 'DİREKSİYON'], ['SPACE', 'EL FRENİ'], ['R', 'KURTAR'], ['F', 'YENİDEN'], ['C', 'KAMERA']],
  howTo: [
    'Herkes aynı gün aynı parkuru sürer. Gece yarısı yeni parkur gelir.',
    'Kontrol noktalarından sırayla geç, bitiş çizgisine en kısa sürede ulaş. Süre ilk gaza bastığında başlar.',
    'Zemin tutuşu değiştirir: asfalt iyi tutar, toprak kaydırır, buz çok kaydırır. Çimde yavaşlarsın.',
    'Rampalardan çıkınca havalanır ve hız kazanırsın.',
    'Takılırsan KURTAR seni son kontrol noktasına götürür ama süre işlemeye devam eder.',
    'İstediğin kadar deneyebilirsin, günün en iyi süresi sayılır. En iyi turun hayalet olarak seninle yarışır.',
  ],
  scenario(seed) {
    const t = themeFor(seed);
    const g = generate(seed);
    return { title: t.place, subtitle: `${t.name} · ${(g.total / 1000).toFixed(2)} km · ${g.cps.length} kontrol noktası${g.ramps.length ? ` · ${g.ramps.length} rampa` : ''}` };
  },

  create(root, ctx) {
    const G = generate(ctx.seed);
    const { theme, pts, tang, norm, dist, surf, cps, ramps, N } = G;
    const quality = ctx.settings.quality || 'high';
    const stage = createStage(root, { quality, bg: theme.sky, fog: [140, 520], fov: 62 });
    const { scene, camera, renderer } = stage;
    const r = makeRng(ctx.seed ^ 0xabcdef);

    // ----- World -----
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const span = Math.max(maxX - minX, maxY - minY) + 700;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(span, span), mat(theme.ground));
    ground.rotation.x = -Math.PI / 2; ground.position.set(cx, 0, cy); ground.receiveShadow = true;
    scene.add(ground);

    // road mesh
    {
      const pos = [], col = [], idx = [];
      const c = new THREE.Color();
      for (let i = 0; i < N; i++) {
        const [x, y] = pts[i], [nx, ny] = norm[i];
        const h = ROAD_W / 2;
        c.setHex(SURF[surf[i]].color);
        if (i % 2) c.offsetHSL(0, 0, 0.008);
        pos.push(x + nx * h, 0.03, y + ny * h, x - nx * h, 0.03, y - ny * h);
        col.push(c.r, c.g, c.b, c.r, c.g, c.b);
        if (i < N - 1) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx); geo.computeVertexNormals();
      const road = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
      road.receiveShadow = true;
      scene.add(road);
      // edge lines + center dashes
      const lpos = [], lidx = [];
      const addQuad = (ax, ay, bx, by, cx2, cy2, dx, dy) => {
        const b0 = lpos.length / 3;
        lpos.push(ax, 0.05, ay, bx, 0.05, by, cx2, 0.05, cy2, dx, 0.05, dy);
        lidx.push(b0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3);
      };
      for (let i = 0; i < N - 1; i++) {
        const [x, y] = pts[i], [nx, ny] = norm[i];
        const [x2, y2] = pts[i + 1], [nx2, ny2] = norm[i + 1];
        for (const s of [1, -1]) {
          const o1 = s * (ROAD_W / 2 - 0.35), o2 = s * (ROAD_W / 2 - 0.6);
          addQuad(x + nx * o1, y + ny * o1, x + nx * o2, y + ny * o2, x2 + nx2 * o1, y2 + ny2 * o1, x2 + nx2 * o2, y2 + ny2 * o2);
        }
        if (surf[i] === 'asfalt' && Math.floor(i / 3) % 2 === 0) {
          addQuad(x + nx * 0.12, y + ny * 0.12, x - nx * 0.12, y - ny * 0.12, x2 + nx2 * 0.12, y2 + ny2 * 0.12, x2 - nx2 * 0.12, y2 - ny2 * 0.12);
        }
      }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3));
      lg.setIndex(lidx); lg.computeVertexNormals();
      scene.add(new THREE.Mesh(lg, new THREE.MeshLambertMaterial({ color: 0xf4f1e6 })));
    }

    // trees (instanced) + collision grid
    const treeGrid = new Map();
    const treeList = [];
    {
      const count = Math.floor((G.total / 4) * theme.trees);
      const trunkGeo = new THREE.CylinderGeometry(0.22, 0.22, 1.4, 6);
      const topGeo = new THREE.ConeGeometry(1.5, 3.6, 7);
      const trunks = new THREE.InstancedMesh(trunkGeo, mat(0x7a5232), count);
      const tops = new THREE.InstancedMesh(topGeo, mat(theme.tree), count);
      trunks.castShadow = tops.castShadow = quality !== 'low';
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3();
      let placed = 0;
      for (let t = 0; t < count * 3 && placed < count; t++) {
        const i = r.int(0, N - 1);
        const side = r.chance(0.5) ? 1 : -1;
        const off = ROAD_W / 2 + r.range(4, 60) * (r.chance(0.6) ? 0.45 : 1);
        const x = pts[i][0] + norm[i][0] * off * side, y = pts[i][1] + norm[i][1] * off * side;
        if (nearestDist(x, y).d < ROAD_W / 2 + 3.5) continue;
        const sc = r.range(0.8, 1.5);
        s3.set(sc, sc, sc);
        p3.set(x, 0.7 * sc, y); m4.compose(p3, q, s3); trunks.setMatrixAt(placed, m4);
        p3.set(x, 2.9 * sc, y); m4.compose(p3, q, s3); tops.setMatrixAt(placed, m4);
        const k = `${Math.floor(x / 10)},${Math.floor(y / 10)}`;
        if (!treeGrid.has(k)) treeGrid.set(k, []);
        treeGrid.get(k).push([x, y, 0.55 * sc]);
        treeList.push([x, y]);
        placed++;
      }
      trunks.count = tops.count = placed;
      scene.add(trunks, tops);
    }
    function nearestDist(x, y) {
      let best = Infinity, bi = 0;
      for (let i = 0; i < N; i += 3) {
        const d = (pts[i][0] - x) ** 2 + (pts[i][1] - y) ** 2;
        if (d < best) { best = d; bi = i; }
      }
      return { d: Math.sqrt(best), i: bi };
    }
    // mountains ring
    {
      const R = span * 0.42;
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2 + r.range(-0.1, 0.1);
        const h = r.range(60, 150);
        const m = new THREE.Mesh(new THREE.ConeGeometry(r.range(70, 130), h, 6), mat(theme.mount));
        m.position.set(cx + Math.cos(a) * R, h / 2 - 2, cy + Math.sin(a) * R);
        scene.add(m);
        if (theme.key === 'kis' || h > 120) {
          const cap = new THREE.Mesh(new THREE.ConeGeometry(m.geometry.parameters.radius * 0.3, h * 0.3, 6), mat(0xffffff));
          cap.position.set(m.position.x, h - h * 0.15 - 2, m.position.z);
          scene.add(cap);
        }
      }
    }
    // gates
    const gates = cps.map((k, ci) => {
      const g = new THREE.Group();
      const finish = ci === cps.length - 1;
      const color = finish ? 0xffffff : 0xff6b3d;
      const [x, y] = pts[k], [nx, ny] = norm[k];
      const h = ROAD_W / 2 + 1;
      for (const s of [1, -1]) {
        const post = box(0.5, 5, 0.5, 0x23303d, 0, 2.5, 0);
        post.position.set(x + nx * h * s, 2.5, y + ny * h * s);
        g.add(post);
      }
      const len = ROAD_W + 2;
      const banner = new THREE.Group();
      if (finish) {
        for (let j = 0; j < 14; j++) for (let rr = 0; rr < 2; rr++) {
          banner.add(box(len / 14, 0.5, 0.2, (j + rr) % 2 ? 0x111111 : 0xffffff, -len / 2 + (j + 0.5) * (len / 14), 4.6 + rr * 0.5, 0));
        }
      } else banner.add(box(len, 1, 0.25, color, 0, 4.85, 0, { unique: true }));
      banner.position.set(x, 0, y);
      banner.rotation.y = -Math.atan2(ny, nx);
      g.add(banner);
      scene.add(g);
      if (finish) {
        // ground checkers
        for (let j = 0; j < 12; j++) for (let rr = 0; rr < 2; rr++) {
          const o = -ROAD_W / 2 + (j + 0.5) * (ROAD_W / 12);
          const t = (rr - 0.5) * 1;
          const sq = box(ROAD_W / 12, 0.02, 1, (j + rr) % 2 ? 0x111111 : 0xffffff, x + nx * o + tang[k][0] * t, 0.06, y + ny * o + tang[k][1] * t);
          sq.rotation.y = -Math.atan2(tang[k][1], tang[k][0]);
          scene.add(sq);
        }
      }
      return { group: g, banner, k };
    });
    // start line
    {
      const k = 30;
      const [x, y] = pts[k], [tx, ty] = tang[k];
      const s = box(1, 0.02, ROAD_W - 1, 0xffffff, x, 0.06, y);
      s.rotation.y = -Math.atan2(ty, tx);
      scene.add(s);
    }
    // ramps
    const RAMP_LEN = 8, RAMP_H = 1.4;
    const rampInfo = ramps.map((k) => {
      const kEnd = k + Math.round(RAMP_LEN / STEP);
      const [x, y] = pts[k], [tx, ty] = tang[k];
      const geo = new THREE.BufferGeometry();
      const w = ROAD_W / 2 - 0.5;
      const v = [0, 0, -w, RAMP_LEN, RAMP_H, -w, RAMP_LEN, 0, -w, 0, 0, w, RAMP_LEN, RAMP_H, w, RAMP_LEN, 0, w];
      geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      geo.setIndex([0, 1, 2, 3, 5, 4, 0, 3, 4, 0, 4, 1, 2, 1, 4, 2, 4, 5]);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat(0xd9a33a, { side: THREE.DoubleSide }));
      m.castShadow = m.receiveShadow = true;
      m.position.set(x, 0.03, y);
      m.rotation.y = -Math.atan2(ty, tx);
      scene.add(m);
      // stripes
      for (let j = 0; j < 4; j++) {
        const st = box(0.6, 0.05, ROAD_W - 1.2, 0x23303d, 0, 0, 0);
        const t = (j + 0.5) / 4;
        st.position.set(t * RAMP_LEN, t * RAMP_H + 0.04, 0);
        st.rotation.z = Math.atan2(RAMP_H, RAMP_LEN);
        m.add(st);
      }
      return { k, kEnd };
    });

    // ----- Car -----
    const car = buildVehicle('hatch', 0xf2c230);
    scene.add(car.group);
    let ghostCar = null;
    const ghost = ctx.ghost;
    if (ghost && ghost.p && ghost.p.length > 6) {
      const gc = buildVehicle('hatch', 0x7fd3ff);
      gc.group.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.35; o.castShadow = false; } });
      scene.add(gc.group);
      ghostCar = gc;
    }

    const S = {
      x: pts[25][0], y: pts[25][1], h: Math.atan2(tang[25][1], tang[25][0]),
      vx: 0, vy: 0, yawRate: 0, steer: 0, alt: 0, vz: 0, air: false,
      idx: 25, cp: 0, t: 0, started: false, done: false, recovers: 0, splits: [], maxV: 0,
      lastCp: { x: pts[25][0], y: pts[25][1], h: Math.atan2(tang[25][1], tang[25][0]), idx: 25 },
      cam: 0, onRampK: -1, rampY: 0, surfName: 'asfalt', offroad: false,
    };
    window.__S = S; window.__G = G;
    const eng = audioLoop('engine'), skid = audioLoop('wind');
    const GEARS = [0, 9, 17, 25, 33, 41, 60];
    const rec = [];
    let recT = 0;

    // ----- HUD -----
    const hud = document.createElement('div');
    hud.innerHTML = `
      <div class="hud hud-time" id="vt">0.00</div>
      <div class="hud hud-boxes"><div class="hbox"><small>KONTROL</small><b id="vcp">0/${cps.length}</b></div><div class="hbox"><small>KM/S</small><b id="vsp">0</b></div><div class="hbox" id="vsurfB"><small>ZEMİN</small><b id="vsurf">Asfalt</b></div></div>
      <div class="banner" id="vban" style="opacity:0"></div>
      <div class="hint" id="vhint">Gaza basınca süre başlar</div>`;
    root.appendChild(hud);
    const $ = (id) => hud.querySelector('#' + id);
    const mm = document.createElement('canvas');
    mm.width = mm.height = 220;
    mm.style.cssText = 'position:absolute;z-index:4;right:calc(10px + var(--safe-r));top:calc(50px + var(--safe-t));width:84px;height:84px;pointer-events:none;opacity:.9';
    root.appendChild(mm);
    const mctx = mm.getContext('2d');
    const mmScale = 200 / Math.max(maxX - minX, maxY - minY);
    const mmP = (x, y) => [10 + (x - minX) * mmScale + (200 - (maxX - minX) * mmScale) / 2, 10 + (y - minY) * mmScale + (200 - (maxY - minY) * mmScale) / 2];
    const mmBase = document.createElement('canvas');
    mmBase.width = mmBase.height = 220;
    {
      const c = mmBase.getContext('2d');
      c.fillStyle = 'rgba(20,32,46,.6)'; c.beginPath(); c.roundRect(0, 0, 220, 220, 24); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineJoin = 'round'; c.beginPath();
      pts.forEach((p, i) => { const [a, b] = mmP(p[0], p[1]); i ? c.lineTo(a, b) : c.moveTo(a, b); });
      c.stroke();
      const [fx, fy] = mmP(pts[N - 4][0], pts[N - 4][1]);
      c.fillStyle = '#3fb56b'; c.beginPath(); c.arc(fx, fy, 8, 0, 7); c.fill();
    }
    let banTimer = 0;
    const banner = (txt, sub = '', color = '#fff') => {
      const b = $('vban');
      b.innerHTML = `<span style="color:${color}">${txt}</span>${sub ? `<small>${sub}</small>` : ''}`;
      b.style.opacity = 1; banTimer = 1.6;
    };

    // ----- Controls -----
    const ctl = createControls(root, {
      steer: 'arrows',
      buttons: [
        { id: 'gas', label: 'GAZ', key: 'w arrowup', big: true, color: '#3fb56b' },
        { id: 'brake', label: 'FREN', sub: 'GERİ', key: 's arrowdown', color: '#e5484d' },
        { id: 'hb', label: 'EL', sub: 'FRENİ', key: ' ', color: '#2d3f54' },
      ],
    });
    ctx.addTopButton('Kamera', () => { S.cam = (S.cam + 1) % 3; });
    ctx.addTopButton('Kurtar', () => recover());
    const onKey = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'r') recover();
      if (k === 'f' || k === 'backspace') ctx.restart();
      if (k === 'c') S.cam = (S.cam + 1) % 3;
    };
    window.addEventListener('keydown', onKey);

    function recover() {
      if (S.done) return;
      const L = S.lastCp;
      S.x = L.x; S.y = L.y; S.h = L.h; S.vx = S.vy = 0; S.yawRate = 0; S.idx = L.idx; S.alt = 0; S.vz = 0; S.air = false;
      if (S.started) { S.recovers++; banner('KURTARILDI', 'süre devam ediyor'); }
    }

    function nearestIdx(x, y, from) {
      let best = Infinity, bi = from;
      const lo = Math.max(0, from - 25), hi = Math.min(N - 1, from + 40);
      for (let i = lo; i <= hi; i++) {
        const d = (pts[i][0] - x) ** 2 + (pts[i][1] - y) ** 2;
        if (d < best) { best = d; bi = i; }
      }
      return { i: bi, d: Math.sqrt(best) };
    }

    const parSpeed = 27; // m/s reference for share colors
    const camPos = new THREE.Vector3(S.x - 8, 4, S.y);
    const camLook = new THREE.Vector3(S.x, 1, S.y);
    camera.position.copy(camPos);

    const loop = createLoop((dt) => {
      ctl.update(dt);
      const gas = ctl.held.gas, brk = ctl.held.brake, hb = ctl.held.hb;
      if (!S.started && !S.done && (gas || brk)) { S.started = true; ctx.attemptStarted(); $('vhint').style.opacity = 0; }
      if (S.started && !S.done) S.t += dt;

      // steering smoothing
      const target = ctl.steer;
      const rate = Math.abs(target) > Math.abs(S.steer) ? 3.2 : 5.5;
      S.steer += clamp(target - S.steer, -rate * dt, rate * dt);

      // local frame velocities
      const fx = Math.cos(S.h), fy = Math.sin(S.h);
      let vf = S.vx * fx + S.vy * fy;
      let vr = -S.vx * fy + S.vy * fx;

      // surface
      const near = nearestIdx(S.x, S.y, S.idx);
      if (near.d < 30) S.idx = near.i;
      const onRoad = near.d < ROAD_W / 2 + 0.6;
      const sname = onRoad ? surf[S.idx] : 'cim';
      const sf = SURF[sname];
      S.surfName = sname;

      if (!S.air && !S.done) {
        // engine & brakes
        const vmax = 44 * sf.vmax;
        let a = 0;
        if (gas) a += vf < -0.5 ? 18 : 16 * Math.max(0, 1 - vf / vmax) * (sname === 'buz' ? 0.55 : 1);
        if (brk) a += vf > 0.5 ? -24 * (sname === 'buz' ? 0.45 : 1) : (vf > -13 ? -9 : 0);
        if (hb) a += vf > 0 ? -5 : 5;
        a -= Math.sign(vf) * (0.5 + 0.0042 * vf * vf);
        if (sname === 'cim') a -= Math.sign(vf) * 4;
        const nvf = vf + a * dt;
        vf = (!gas && !brk && Math.sign(nvf) !== Math.sign(vf) && Math.abs(vf) < 1) ? 0 : nvf;
        // yaw
        const maxSteer = 0.62 / (1 + Math.abs(vf) / 26);
        const delta = S.steer * maxSteer;
        let yaw = (vf * Math.tan(delta)) / car.wheelbase;
        const lim = (sf.lat / Math.max(Math.abs(vf), 3)) * (hb ? 2.1 : 1);
        yaw = clamp(yaw, -lim, lim);
        S.yawRate += (yaw - S.yawRate) * Math.min(1, dt * (hb ? 6 : 10));
        // lateral grip
        const grip = sf.grip * (hb ? 0.22 : 1);
        vr *= Math.exp(-grip * dt);
      } else if (S.air) {
        S.yawRate *= Math.exp(-1.5 * dt);
      }
      if (S.done) { vf *= Math.exp(-2.5 * dt); vr *= Math.exp(-3 * dt); S.yawRate *= Math.exp(-3 * dt); }
      S.h += S.yawRate * dt;
      const nfx = Math.cos(S.h), nfy = Math.sin(S.h);
      // rebuild world velocity from previous world vel in new frame: keep world vel, recompute
      S.vx = fx * vf - fy * vr; S.vy = fy * vf + fx * vr;
      // after heading change, velocity stays in world frame -> lateral slip appears next frame
      S.x += S.vx * dt; S.y += S.vy * dt;
      const speed = Math.hypot(S.vx, S.vy);
      S.maxV = Math.max(S.maxV, speed);

      // ramps
      if (!S.air) {
        let ry = 0;
        for (const rp of rampInfo) {
          if (S.idx >= rp.k && S.idx <= rp.kEnd && near.d < ROAD_W / 2 - 0.3) {
            const along = (S.x - pts[rp.k][0]) * tang[rp.k][0] + (S.y - pts[rp.k][1]) * tang[rp.k][1];
            if (along >= 0 && along <= RAMP_LEN) ry = (along / RAMP_LEN) * RAMP_H;
            if (along > RAMP_LEN - 0.6 && vf > 6 && S.onRampK === rp.k) {
              S.air = true; S.vz = vf * 0.2 + 2.5; S.alt = RAMP_H;
              const boost = 1.1;
              S.vx *= boost; S.vy *= boost;
              vibrate(15); sfx.whoosh();
            }
            S.onRampK = rp.k;
          }
        }
        if (!S.air) S.alt = ry;
        if (ry === 0) S.onRampK = -1;
      } else {
        S.vz -= 20 * dt;
        S.alt += S.vz * dt;
        if (S.alt <= 0) { S.alt = 0; S.air = false; S.onRampK = -1; if (S.vz < -9) vibrate(25); if (S.vz < -4) sfx.thud(); S.vz = 0; }
      }

      // tree collisions
      const gx = Math.floor(S.x / 10), gy = Math.floor(S.y / 10);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const list = treeGrid.get(`${gx + dx},${gy + dy}`);
        if (!list) continue;
        for (const [tx, ty, tr] of list) {
          const cxp = S.x + nfx * 1.25, cyp = S.y + nfy * 1.25;
          const ddx = cxp - tx, ddy = cyp - ty;
          const d = Math.hypot(ddx, ddy), min = 1.6 + tr;
          if (d < min && S.alt < 2) {
            const nx = ddx / (d || 1), ny = ddy / (d || 1);
            S.x += nx * (min - d); S.y += ny * (min - d);
            const vn = S.vx * nx + S.vy * ny;
            if (vn < 0) { S.vx -= 1.4 * vn * nx; S.vy -= 1.4 * vn * ny; S.vx *= 0.45; S.vy *= 0.45; if (-vn > 4) { vibrate(40); sfx.bump(Math.min(1, -vn / 12)); } }
          }
        }
      }

      // checkpoints
      if (!S.done && S.cp < cps.length) {
        const k = cps[S.cp];
        if (S.idx >= k && near.d < ROAD_W / 2 + 3) {
          const split = S.t;
          S.splits.push(split);
          S.lastCp = { x: pts[k][0], y: pts[k][1], h: Math.atan2(tang[k][1], tang[k][0]), idx: k };
          gates[S.cp].banner.children.forEach((c) => { if (c.material && S.cp < cps.length - 1) c.material.color.setHex(0x3fb56b); });
          S.cp++;
          vibrate(15); sfx.checkpoint();
          let sub = '';
          let color = '#fff';
          if (ghost && ghost.splits && ghost.splits[S.cp - 1] != null) {
            const d = split - ghost.splits[S.cp - 1];
            sub = `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)} en iyine göre`;
            color = d <= 0 ? '#5fe08a' : '#ff8f8f';
          }
          if (S.cp === cps.length) finish(); else banner(fmtTime(split), sub, color);
        } else if (S.idx > k + 12 && near.d < ROAD_W) {
          // skipped a gate
          if (!S._warned) { banner('KONTROL NOKTASI!', 'geri dön ya da KURTAR'); S._warned = true; }
        } else S._warned = false;
      }

      // ghost recording
      if (S.started && !S.done) {
        recT += dt;
        if (recT >= 0.1) { recT -= 0.1; rec.push(+S.x.toFixed(2), +S.y.toFixed(2), +S.h.toFixed(3)); }
      }

      // ----- render update -----
      car.group.position.set(S.x, S.alt, S.y);
      car.group.rotation.set(0, -S.h, 0);
      if (S.air) car.group.rotation.z = clamp(S.vz * 0.02, -0.25, 0.25);
      else if (S.alt > 0) car.group.rotation.z = Math.atan2(RAMP_H, RAMP_LEN);
      const steerVis = -S.steer * 0.5;
      car.frontWheels.forEach((w) => { w.rotation.y = steerVis; });
      car.allWheels.forEach((w) => { w.children.forEach((c) => { c.rotation.y += vf * dt / 0.36; }); });

      if (ghostCar) {
        const gi = Math.min(Math.floor(S.t / 0.1), ghost.p.length / 3 - 2);
        if (S.started && gi >= 0) {
          const f = S.t / 0.1 - gi;
          const a = gi * 3, b = a + 3;
          const lx = ghost.p[a] + (ghost.p[b] - ghost.p[a]) * f;
          const ly = ghost.p[a + 1] + (ghost.p[b + 1] - ghost.p[a + 1]) * f;
          const lh = ghost.p[a + 2] + wrapAngle(ghost.p[b + 2] - ghost.p[a + 2]) * f;
          ghostCar.group.position.set(lx, 0, ly);
          ghostCar.group.rotation.y = -lh;
          ghostCar.group.visible = true;
        } else {
          ghostCar.group.position.set(pts[25][0], 0, pts[25][1]);
          ghostCar.group.rotation.y = -Math.atan2(tang[25][1], tang[25][0]);
        }
      }

      // camera
      const velH = speed > 4 ? Math.atan2(S.vy, S.vx) : S.h;
      const camH = S.h + wrapAngle(velH - S.h) * 0.35 * (vf > 0 ? 1 : 0);
      let back, up, ahead;
      const pw = renderer.domElement.clientWidth < renderer.domElement.clientHeight;
      if (S.cam === 0) { back = pw ? 9.5 : 7.2; up = pw ? 3.8 : 3.1; ahead = 5; }
      else if (S.cam === 1) { back = 13; up = 7.5; ahead = 6; }
      else { back = -0.6; up = 1.45; ahead = 20; }
      const tx = S.x - Math.cos(camH) * back, ty = S.y - Math.sin(camH) * back;
      const want = new THREE.Vector3(tx, up + S.alt * 0.6, ty);
      const k1 = S.cam === 2 ? 1 : 1 - Math.exp(-7 * dt);
      camPos.lerp(want, k1);
      camLook.lerp(new THREE.Vector3(S.x + Math.cos(camH) * ahead, 1 + S.alt * 0.5, S.y + Math.sin(camH) * ahead), S.cam === 2 ? 1 : 1 - Math.exp(-10 * dt));
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      const fovT = (pw ? 72 : 62) + Math.min(14, speed * 0.3);
      camera.fov += (fovT - camera.fov) * Math.min(1, dt * 3);
      camera.updateProjectionMatrix();
      stage.followSun(S.x, S.y);
      car.group.visible = S.cam !== 2;
      renderer.render(scene, camera);

      // sound
      {
        const sp = Math.abs(vf);
        let gi = 0; while (gi < GEARS.length - 2 && sp > GEARS[gi + 1]) gi++;
        const rpm = sp < 0.5 ? 0.05 : 0.25 + 0.75 * (sp - GEARS[gi]) / (GEARS[gi + 1] - GEARS[gi]);
        eng.set({ rpm: S.done ? 0.05 : rpm, load: S.air ? 0.4 : gas ? 1 : 0.2 });
        const slip = (Math.abs(vr) - 2.5) / 7;
        skid.set({ level: S.air || S.done ? 0 : clamp(slip, 0, 1) * (onRoad ? 1 : 0.4), pitch: sname === 'buz' ? 0.9 : 0.55 });
      }
      // HUD
      $('vt').textContent = fmtTime(S.t);
      $('vcp').textContent = `${S.cp}/${cps.length}`;
      $('vsp').textContent = Math.round(Math.abs(vf) * 3.6);
      $('vsurf').textContent = sname === 'cim' ? 'Çim' : SURF[sname].label;
      $('vsurfB').className = 'hbox' + (sname === 'buz' ? ' warn' : '');
      if (banTimer > 0) { banTimer -= dt; if (banTimer <= 0) $('vban').style.opacity = 0; }
      if (near.d > 70 && !S.done && S.started) { if (!S._far) { banner('PİSTTEN ÇOK UZAKSIN', 'KURTAR\'a bas'); S._far = true; } } else S._far = false;
      // minimap
      mctx.clearRect(0, 0, 220, 220);
      mctx.drawImage(mmBase, 0, 0);
      if (S.cp < cps.length) {
        const [gx2, gy2] = mmP(pts[cps[S.cp]][0], pts[cps[S.cp]][1]);
        mctx.fillStyle = '#ff6b3d'; mctx.beginPath(); mctx.arc(gx2, gy2, 7, 0, 7); mctx.fill();
      }
      const [px, py] = mmP(S.x, S.y);
      mctx.fillStyle = '#f2c230'; mctx.strokeStyle = '#14202e'; mctx.lineWidth = 3;
      mctx.beginPath(); mctx.arc(px, py, 9, 0, 7); mctx.fill(); mctx.stroke();
    });

    function finish() {
      S.done = true;
      const t = S.t;
      banner(fmtTime(t), 'BİTİŞ!', '#5fe08a');
      // sector colors vs par
      const sectors = [];
      let prevT = 0, prevD = dist[25];
      cps.forEach((k, i) => {
        const st = S.splits[i] - prevT;
        const par = (dist[k] - prevD) / parSpeed;
        sectors.push(st <= par ? '🟩' : st <= par * 1.12 ? '🟨' : '🟥');
        prevT = S.splits[i]; prevD = dist[k];
      });
      ctx.finish({
        success: true,
        score: +t.toFixed(3),
        headline: fmtTime(t),
        title: 'Bitiş!',
        subline: `${theme.place} · ${(G.total / 1000).toFixed(2)} km`,
        details: [
          ['Süre', fmtTime(t)],
          ['Kurtarma', S.recovers],
          ['En yüksek hız', `${Math.round(S.maxV * 3.6)} km/s`],
          ['Ortalama', `${Math.round(((dist[N - 4] - dist[25]) / t) * 3.6)} km/s`],
          ...S.splits.map((s, i) => [i === cps.length - 1 ? 'Bitiş' : `Kontrol ${i + 1}`, fmtTime(s)]),
        ],
        share: `🏎️ ${fmtTime(t)}${S.recovers ? ` · 🔁${S.recovers}` : ''}\n${sectors.join('')}`,
        ghost: { p: rec, splits: S.splits.slice() },
        delay: 1400,
      });
    }

    return {
      destroy() {
        loop.stop(); ctl.destroy(); window.removeEventListener('keydown', onKey);
        stage.dispose(); hud.remove(); mm.remove();
      },
    };
  },
};
