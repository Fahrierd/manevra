// Shared low-poly Three.js helpers.
import * as THREE from '../vendor/three.module.min.js';
export { THREE };

export function createStage(root, { quality = 'high', fov = 55, bg = 0x9fd3e6, fog = null } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'main';
  root.prepend(canvas);
  const low = quality === 'low';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  if (fog) scene.fog = new THREE.Fog(bg, fog[0], fog[1]);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.3, 2000);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x6b7a55, 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff3dc, 1.9);
  sun.position.set(40, 80, 25);
  sun.castShadow = !low;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 220;
  sun.shadow.bias = -0.0008;
  scene.add(sun, sun.target);

  const resize = () => {
    const w = root.clientWidth || window.innerWidth;
    const h = root.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  window.addEventListener('orientationchange', resize);

  // keep the shadow frustum around a focus point
  const followSun = (x, z) => {
    sun.position.set(x + 40, 80, z + 25);
    sun.target.position.set(x, 0, z);
  };

  const dispose = () => {
    ro.disconnect();
    window.removeEventListener('orientationchange', resize);
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    });
    renderer.dispose();
    clearMatCache();
    canvas.remove();
  };
  return { renderer, scene, camera, sun, followSun, resize, dispose, canvas };
}

export function createLoop(step) {
  let raf = 0, last = 0, running = true;
  const frame = (t) => {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
    last = t;
    step(dt);
  };
  raf = requestAnimationFrame(frame);
  const vis = () => { last = 0; };
  document.addEventListener('visibilitychange', vis);
  return { stop() { running = false; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); } };
}

// ---- materials ----
const matCache = new Map();
export function mat(color, opts = {}) {
  const { unique, ...rest } = opts;
  const key = color + JSON.stringify(rest);
  if (!matCache.has(key) || unique) {
    const m = new THREE.MeshLambertMaterial({ color, flatShading: true, ...rest });
    if (unique) return m;
    matCache.set(key, m);
  }
  return matCache.get(key);
}
export function clearMatCache() { matCache.clear(); }

export function box(w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'object' ? color : mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
export function cyl(r, h, color, segs = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, segs), mat(color));
  m.castShadow = true;
  return m;
}

function wheel(r = 0.36, w = 0.26) {
  const g = new THREE.Group();
  const tire = cyl(r, w, 0x1d1f22, 12);
  tire.rotation.x = Math.PI / 2;
  const hub = cyl(r * 0.5, w + 0.02, 0xb8bcc2, 8);
  hub.rotation.x = Math.PI / 2;
  g.add(tire, hub);
  return g;
}

/*
  Vehicles face +X. Origin = rear axle center on the ground.
  Returns { group, frontWheels:[...], allWheels:[...], length, width, front, rear, wheelbase }
*/
export function buildVehicle(type = 'hatch', color = 0xf2c230) {
  const g = new THREE.Group();
  const fw = [], aw = [];
  let L, W, wb, front, rear;
  const addWheels = (wbase, track, r = 0.36, frontSteer = true) => {
    for (const [x, steer] of [[0, false], [wbase, true]]) {
      for (const s of [-1, 1]) {
        const w = wheel(r);
        w.position.set(x, r, (s * track) / 2);
        g.add(w); aw.push(w);
        if (steer === frontSteer) fw.push(w);
      }
    }
  };
  if (type === 'hatch') {
    wb = 2.5; front = 3.25; rear = 0.75; W = 1.8;
    g.add(box(4.0, 0.62, 1.8, color, 1.25, 0.62, 0));
    g.add(box(2.1, 0.62, 1.62, color, 0.9, 1.24, 0));
    g.add(box(0.06, 0.5, 1.5, 0x2a3440, 1.97, 1.22, 0)); // windscreen
    g.add(box(0.06, 0.46, 1.5, 0x2a3440, -0.16, 1.22, 0));
    g.add(box(1.7, 0.44, 0.05, 0x2a3440, 0.95, 1.24, 0.82));
    g.add(box(1.7, 0.44, 0.05, 0x2a3440, 0.95, 1.24, -0.82));
    g.add(box(0.05, 0.16, 0.36, 0xff5a5a, -0.76, 0.75, 0.6));
    g.add(box(0.05, 0.16, 0.36, 0xff5a5a, -0.76, 0.75, -0.6));
    g.add(box(0.05, 0.16, 0.34, 0xfff6c8, 3.26, 0.72, 0.6));
    g.add(box(0.05, 0.16, 0.34, 0xfff6c8, 3.26, 0.72, -0.6));
    addWheels(wb, 1.56, 0.36);
  } else if (type === 'pickup') {
    wb = 3.6; front = 4.55; rear = 1.15; W = 2.0;
    g.add(box(5.7, 0.7, 2.0, color, 1.7, 0.85, 0));               // chassis/body
    g.add(box(2.2, 0.9, 1.9, color, 2.95, 1.62, 0));              // cab
    g.add(box(0.06, 0.66, 1.75, 0x2a3440, 4.06, 1.62, 0));
    g.add(box(1.9, 0.5, 0.05, 0x2a3440, 2.9, 1.7, 0.95));
    g.add(box(1.9, 0.5, 0.05, 0x2a3440, 2.9, 1.7, -0.95));
    g.add(box(2.7, 0.35, 0.1, color, 0.4, 1.35, 0.95));           // bed walls
    g.add(box(2.7, 0.35, 0.1, color, 0.4, 1.35, -0.95));
    g.add(box(0.1, 0.35, 2.0, color, -1.1, 1.35, 0));
    g.add(box(0.3, 0.25, 2.04, 0x9aa0a6, -1.2, 0.6, 0));          // bumper
    g.add(box(0.3, 0.3, 2.04, 0x9aa0a6, 4.62, 0.62, 0));
    g.add(box(0.05, 0.18, 0.4, 0xfff6c8, 4.6, 0.98, 0.7));
    g.add(box(0.05, 0.18, 0.4, 0xfff6c8, 4.6, 0.98, -0.7));
    addWheels(wb, 1.72, 0.42);
  } else if (type === 'sedan') {
    wb = 2.8; front = 3.7; rear = 0.95; W = 1.85;
    g.add(box(4.65, 0.6, 1.85, color, 1.37, 0.6, 0));
    g.add(box(2.3, 0.52, 1.66, color, 1.2, 1.15, 0));
    g.add(box(2.25, 0.4, 1.7, 0x2a3440, 1.2, 1.12, 0));
    addWheels(wb, 1.6, 0.34);
  } else if (type === 'forklift') {
    // rear-steer; origin = FRONT axle (drive axle), body extends backwards
    wb = 1.7; front = 0.55; rear = 2.35; W = 1.25;
    g.add(box(2.0, 0.7, 1.25, color, -0.9, 0.6, 0));
    g.add(box(0.8, 0.9, 1.25, 0x3a3f44, -1.75, 0.9, 0));       // counterweight
    g.add(box(0.06, 1.3, 0.06, 0x222222, -0.3, 1.75, 0.58));
    g.add(box(0.06, 1.3, 0.06, 0x222222, -0.3, 1.75, -0.58));
    g.add(box(0.06, 1.3, 0.06, 0x222222, -1.3, 1.75, 0.58));
    g.add(box(0.06, 1.3, 0.06, 0x222222, -1.3, 1.75, -0.58));
    g.add(box(1.1, 0.06, 1.25, 0x222222, -0.8, 2.42, 0));
    g.add(box(0.5, 0.5, 0.6, 0x23303d, -0.95, 1.2, 0));           // seat/driver
    const mast = new THREE.Group();
    mast.add(box(0.12, 2.2, 0.12, 0x2b2b2b, 0, 1.1, 0.4));
    mast.add(box(0.12, 2.2, 0.12, 0x2b2b2b, 0, 1.1, -0.4));
    mast.position.x = 0.35;
    g.add(mast);
    const carriage = new THREE.Group();
    carriage.add(box(0.1, 0.7, 1.0, 0x2b2b2b, 0.45, 0.4, 0));
    carriage.add(box(1.1, 0.06, 0.12, 0x9aa0a6, 1.0, 0.1, 0.32));
    carriage.add(box(1.1, 0.06, 0.12, 0x9aa0a6, 1.0, 0.1, -0.32));
    g.add(carriage);
    g.userData.carriage = carriage;
    // drive wheels at origin, steer wheels at -wb
    for (const s of [-1, 1]) {
      const w1 = wheel(0.32, 0.24); w1.position.set(0, 0.32, s * 0.55); g.add(w1); aw.push(w1);
      const w2 = wheel(0.26, 0.2); w2.position.set(-wb, 0.26, s * 0.5); g.add(w2); aw.push(w2); fw.push(w2);
    }
  }
  L = front + rear;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, frontWheels: fw, allWheels: aw, length: L, width: W, front, rear, wheelbase: wb };
}

/*
  Trailers face +X. Origin = trailer axle center on ground. Hitch point at (+D, 0).
  Returns { group, D, front (from axle to front of box), rear (axle to rear end), width, wheels }
*/
export function buildTrailer(type = 'camper') {
  const g = new THREE.Group();
  const wheels = [];
  let D, front, rear, W;
  const tongue = (D, fromX) => {
    const len = D - fromX;
    g.add(box(len, 0.12, 0.12, 0x3a3f44, fromX + len / 2, 0.52, 0));
    g.add(box(0.3, 0.1, 0.3, 0x3a3f44, D - 0.1, 0.55, 0));
  };
  const addW = (x, track, r = 0.36) => {
    for (const s of [-1, 1]) { const w = wheel(r); w.position.set(x, r, (s * track) / 2); g.add(w); wheels.push(w); }
  };
  if (type === 'camper') {
    W = 2.4; front = 3.6; rear = 2.6; D = 5.0;
    g.add(box(6.2, 2.3, 2.4, 0xf4f1ea, 0.5, 1.75, 0));
    g.add(box(6.22, 0.22, 2.42, 0x2f7fb4, 0.5, 1.3, 0));
    g.add(box(1.6, 0.6, 0.04, 0x2a3440, 1.3, 2.1, 1.21));
    g.add(box(0.7, 1.6, 0.04, 0xcfc8b8, -1.4, 1.4, 1.21));
    g.add(box(0.04, 0.7, 1.6, 0x2a3440, 3.6, 2.2, 0));
    tongue(D, 3.6);
    addW(0, 2.0);
  } else if (type === 'boat') {
    W = 2.3; front = 3.6; rear = 3.0; D = 5.4;
    g.add(box(6.0, 0.14, 0.14, 0x3a3f44, 0.3, 0.6, 0.7));
    g.add(box(6.0, 0.14, 0.14, 0x3a3f44, 0.3, 0.6, -0.7));
    const hull = new THREE.Group();
    hull.add(box(5.2, 0.7, 2.2, 0xf7f7f7, 0, 0, 0));
    hull.add(box(1.4, 0.55, 1.4, 0xf7f7f7, 3.1, 0.08, 0));
    hull.add(box(5.25, 0.2, 2.25, 0xc23b32, 0, -0.25, 0));
    hull.add(box(1.4, 0.9, 1.5, 0xe9e5dc, -0.4, 0.75, 0));
    hull.add(box(0.06, 0.6, 1.4, 0x2a3440, 0.32, 0.85, 0));
    hull.add(box(0.6, 0.9, 0.5, 0x3a3f44, -2.75, 0.1, 0));
    hull.position.set(0.2, 1.15, 0);
    g.add(hull);
    tongue(D, 3.3);
    addW(0, 1.9);
  } else if (type === 'cargo') {
    W = 2.5; front = 3.4; rear = 4.6; D = 6.0;
    g.add(box(8.0, 2.6, 2.5, 0xdfe3e6, -0.6, 1.9, 0));
    g.add(box(8.02, 0.3, 2.52, 0xd24b3a, -0.6, 2.9, 0));
    g.add(box(0.04, 2.3, 2.3, 0xb0b5ba, -4.62, 1.8, 0));
    tongue(D, 3.4);
    addW(-0.6, 2.1); addW(0.6, 2.1);
  } else { // utility
    W = 2.0; front = 1.6; rear = 1.4; D = 3.4;
    g.add(box(3.0, 0.12, 2.0, 0x6d7177, 0.1, 0.7, 0));
    g.add(box(3.0, 0.4, 0.08, 0x6d7177, 0.1, 0.95, 1.0));
    g.add(box(3.0, 0.4, 0.08, 0x6d7177, 0.1, 0.95, -1.0));
    g.add(box(0.08, 0.4, 2.0, 0x6d7177, -1.4, 0.95, 0));
    g.add(box(1.0, 0.7, 0.9, 0xd8b25c, -0.4, 1.1, 0.3));
    g.add(box(0.8, 0.6, 0.8, 0xd8b25c, 0.7, 1.05, -0.3));
    tongue(D, 1.6);
    addW(0, 1.7, 0.33);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, D, front, rear, width: W, wheels };
}

export function tree(scale = 1, color = 0x3f8f4a) {
  const g = new THREE.Group();
  const trunk = cyl(0.2 * scale, 1.2 * scale, 0x7a5232, 6);
  trunk.position.y = 0.6 * scale;
  const top = new THREE.Mesh(new THREE.ConeGeometry(1.4 * scale, 3.2 * scale, 7), mat(color));
  top.position.y = 2.6 * scale;
  top.castShadow = true;
  g.add(trunk, top);
  return g;
}
export function cone() {
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 10), mat(0xff7a1a));
  c.position.y = 0.38; c.castShadow = true;
  const b = box(0.5, 0.05, 0.5, 0xff7a1a, 0, 0.025, 0);
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.12, 10), mat(0xffffff));
  s.position.y = 0.42;
  g.add(c, b, s);
  return g;
}
export function plane(w, d, color, y = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.receiveShadow = true;
  return m;
}
// a flat line/stripe on the ground, from (x1,z1) to (x2,z2)
export function stripe(x1, z1, x2, z2, width = 0.15, color = 0xffffff, y = 0.02) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, width), mat(color));
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = Math.atan2(-(z2 - z1), x2 - x1);
  m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  m.receiveShadow = true;
  return m;
}

export const PALETTE = [0xd9412b, 0x2f6fb5, 0xf2c230, 0x3a9b5c, 0xe9e5dc, 0x2b2f36, 0x8a4fb8, 0xe07b28, 0x9aa7b4];
