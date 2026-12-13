// Shared helpers for low-speed maneuvering games (Geri Geri, Forklift).
import { THREE, buildVehicle, buildTrailer, tree, cone, box, mat, cyl } from './three-kit.js';

export function obbCorners(o) {
  const c = Math.cos(o.h), s = Math.sin(o.h);
  const hl = o.l / 2, hw = o.w / 2;
  return [[hl, hw], [hl, -hw], [-hl, -hw], [-hl, hw]].map(([a, b]) => [o.x + c * a - s * b, o.y + s * a + c * b]);
}
function project(corners, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const [x, y] of corners) { const p = x * ax + y * ay; if (p < min) min = p; if (p > max) max = p; }
  return [min, max];
}
export function obbOverlap(a, b) {
  const ca = obbCorners(a), cb = obbCorners(b);
  for (const h of [a.h, a.h + Math.PI / 2, b.h, b.h + Math.PI / 2]) {
    const ax = Math.cos(h), ay = Math.sin(h);
    const [a0, a1] = project(ca, ax, ay), [b0, b1] = project(cb, ax, ay);
    if (a1 < b0 || b1 < a0) return false;
  }
  return true;
}
export function circleObb(cx, cy, r, o) {
  const c = Math.cos(-o.h), s = Math.sin(-o.h);
  const dx = cx - o.x, dy = cy - o.y;
  const lx = c * dx - s * dy, ly = s * dx + c * dy;
  const qx = Math.max(-o.l / 2, Math.min(o.l / 2, lx));
  const qy = Math.max(-o.w / 2, Math.min(o.w / 2, ly));
  return (lx - qx) ** 2 + (ly - qy) ** 2 < r * r;
}
export function pointInObb(px, py, o, margin = 0) {
  const c = Math.cos(-o.h), s = Math.sin(-o.h);
  const dx = px - o.x, dy = py - o.y;
  const lx = c * dx - s * dy, ly = s * dx + c * dy;
  return Math.abs(lx) <= o.l / 2 + margin && Math.abs(ly) <= o.w / 2 + margin;
}
export function toLocal(px, py, o) {
  const c = Math.cos(-o.h), s = Math.sin(-o.h);
  const dx = px - o.x, dy = py - o.y;
  return [c * dx - s * dy, s * dx + c * dy];
}

// Place an Object3D at 2D pose (x, y, heading)
export function place(obj, x, y, h, z = 0) {
  obj.position.set(x, z, y);
  obj.rotation.y = -h;
  return obj;
}

// Visual for an obstacle rectangle/circle
export function obstacleMesh(o) {
  const g = new THREE.Group();
  const k = o.kind;
  if (k === 'car' || k === 'truck') {
    const v = buildVehicle(k === 'car' ? 'sedan' : 'pickup', o.color ?? 0x2f6fb5);
    v.group.position.x = -(v.front - v.rear) / 2;
    g.add(v.group);
  } else if (k === 'camper' || k === 'cargo' || k === 'boat' || k === 'utility') {
    const t = buildTrailer(k);
    t.group.position.x = -(t.front - t.rear) / 2;
    g.add(t.group);
  } else if (k === 'bale') {
    g.add(box(o.l, o.height ?? 1.1, o.w, 0xd8b25c, 0, (o.height ?? 1.1) / 2, 0));
  } else if (k === 'table') {
    g.add(box(o.l, 0.08, o.w * 0.5, 0x8a5a33, 0, 0.75, 0));
    g.add(box(o.l, 0.06, o.w * 0.2, 0x8a5a33, 0, 0.45, o.w * 0.4));
    g.add(box(o.l, 0.06, o.w * 0.2, 0x8a5a33, 0, 0.45, -o.w * 0.4));
  } else if (k === 'dock') {
    g.add(box(o.l, 0.25, o.w, 0x9a6b3f, 0, 0.55, 0));
    for (let i = -o.l / 2 + 0.5; i < o.l / 2; i += 2.2) {
      g.add(box(0.25, 1.4, 0.25, 0x6b4a2b, i, 0.3, o.w / 2 - 0.15));
      g.add(box(0.25, 1.4, 0.25, 0x6b4a2b, i, 0.3, -o.w / 2 + 0.15));
    }
  } else if (k === 'water') {
    // invisible, water is drawn by decor
  } else if (k === 'rack') {
    const H = o.height ?? 4;
    for (const s of [-1, 1]) for (let i = -o.l / 2 + 0.1; i <= o.l / 2; i += Math.max(1.2, o.l / Math.round(o.l / 2.7))) {
      g.add(box(0.12, H, 0.12, 0x2f6fb5, i, H / 2, s * (o.w / 2 - 0.06)));
    }
    for (const lv of [0.15, 1.6, 3.0]) {
      if (lv > H) continue;
      g.add(box(o.l, 0.12, 0.12, 0xe07b28, 0, lv, o.w / 2 - 0.06));
      g.add(box(o.l, 0.12, 0.12, 0xe07b28, 0, lv, -o.w / 2 + 0.06));
      g.add(box(o.l, 0.05, o.w, 0x9aa0a6, 0, lv + 0.06, 0));
    }
  } else if (k === 'pallet') {
    g.add(box(o.l, 0.14, o.w, 0xb88a52, 0, 0.07, 0));
    if (o.load) g.add(box(o.l * 0.9, 0.9, o.w * 0.9, o.load, 0, 0.6, 0));
  } else {
    // wall / building / generic
    const H = o.height ?? 2.5;
    g.add(box(o.l, H, o.w, o.color ?? 0xb9b2a4, 0, H / 2, 0));
  }
  return place(g, o.x, o.y, o.h);
}
export function circleMesh(c) {
  if (c.kind === 'tree') { const t = tree(c.r / 0.5 * 0.55, c.color ?? 0x3f8f4a); return place(t, c.x, c.y, 0); }
  if (c.kind === 'rock') {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(c.r * 1.1, 0), mat(0x8d8a84));
    m.castShadow = true; m.position.set(c.x, c.r * 0.6, c.y); return m;
  }
  if (c.kind === 'post' || c.kind === 'light') {
    const g = new THREE.Group();
    const H = c.kind === 'light' ? 6 : 1.2;
    const p = cyl(c.r, H, c.kind === 'light' ? 0x6d7177 : 0xd9c23a, 8);
    p.position.y = H / 2; g.add(p);
    if (c.kind === 'light') g.add(box(1.2, 0.15, 0.3, 0x6d7177, 0.5, H, 0));
    g.position.set(c.x, 0, c.y);
    return g;
  }
  if (c.kind === 'barrel') {
    const p = cyl(c.r, 1.0, 0x2f6fb5, 10); p.position.set(c.x, 0.5, c.y); return p;
  }
  const p = cyl(c.r, 1, 0x888888); p.position.set(c.x, 0.5, c.y); return p;
}
export function coneMesh(c) { return place(cone(), c.x, c.y, 0); }

// Decor: flat colored rectangles and plain boxes (no collision)
export function decorMesh(d) {
  if (d.k === 'rect') {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(d.l, d.w), mat(d.color, d.opts || {}));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -(d.h || 0);
    m.position.set(d.x, d.z ?? 0.01, d.y);
    m.receiveShadow = true;
    return m;
  }
  if (d.k === 'line') {
    const len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, d.wd || 0.15), mat(d.color ?? 0xffffff));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -Math.atan2(d.y2 - d.y1, d.x2 - d.x1);
    m.position.set((d.x1 + d.x2) / 2, d.z ?? 0.025, (d.y1 + d.y2) / 2);
    return m;
  }
  if (d.k === 'box') {
    const g = new THREE.Group();
    g.add(box(d.l, d.hgt, d.w, d.color, 0, (d.z ?? 0) + d.hgt / 2, 0));
    return place(g, d.x, d.y, d.h || 0);
  }
  return new THREE.Group();
}

// Outline + fill target zone. Returns { setState(state) } where state in 'idle'|'partial'|'ok'
export function zoneMesh(zn) {
  const g = new THREE.Group();
  const fillMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false });
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(zn.l, zn.w), fillMat);
  fill.rotation.x = -Math.PI / 2;
  fill.position.y = 0.035;
  g.add(fill);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const t = 0.18;
  const mk = (l, w, x, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(l, w), lineMat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.045, y); g.add(m); };
  mk(zn.l, t, 0, zn.w / 2); mk(zn.l, t, 0, -zn.w / 2); mk(t, zn.w, zn.l / 2, 0); mk(t, zn.w, -zn.l / 2, 0);
  // arrow showing which way the trailer front should face
  const arrow = new THREE.Mesh(new THREE.CircleGeometry(0.9, 3), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
  arrow.rotation.x = -Math.PI / 2;
  arrow.position.set(zn.l / 2 - 1.4, 0.05, 0);
  g.add(arrow);
  place(g, zn.x, zn.y, zn.h);
  const colors = { idle: 0xffffff, partial: 0xf2b134, ok: 0x3fb56b };
  return {
    group: g,
    setState(s) { fillMat.color.setHex(colors[s]); lineMat.color.setHex(colors[s]); fillMat.opacity = s === 'idle' ? 0.18 : 0.35; },
  };
}

// Simple hitch-angle gauge (SVG); value in radians
export function gaugeEl(label = 'BAĞLANTI') {
  const d = document.createElement('div');
  d.className = 'hbox';
  d.style.minWidth = '74px';
  d.innerHTML = `<small>${label}</small><svg viewBox="-40 -40 80 44" width="62" height="34" style="display:block;margin:0 auto">
    <path d="M-32 0 A32 32 0 0 1 32 0" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="7"/>
    <path d="M-32 0 A32 32 0 0 1 -22.6 -22.6" fill="none" stroke="#e5484d" stroke-width="7"/>
    <path d="M22.6 -22.6 A32 32 0 0 1 32 0" fill="none" stroke="#e5484d" stroke-width="7"/>
    <line x1="0" y1="0" x2="0" y2="-30" stroke="#fff" stroke-width="3" stroke-linecap="round" class="needle"/>
    <circle r="4" fill="#fff"/></svg>`;
  const needle = d.querySelector('.needle');
  return { el: d, set(a) { needle.setAttribute('transform', `rotate(${Math.max(-90, Math.min(90, (a * 180) / Math.PI))})`); } };
}
