// 2D canvas helpers shared by 2D games.
export function createCanvas(root) {
  const canvas = document.createElement('canvas');
  canvas.className = 'main';
  root.prepend(canvas);
  const g = canvas.getContext('2d');
  const view = { w: 0, h: 0, dpr: 1 };
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = root.clientWidth || window.innerWidth, h = root.clientHeight || window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    view.w = w; view.h = h; view.dpr = dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  return { canvas, g, view, resize, dispose() { ro.disconnect(); canvas.remove(); } };
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function el(html) {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstChild;
}

export const FONT = (px, weight = 800) => `${weight} ${px}px Inter, system-ui, sans-serif`;
export const DISPLAY = (px) => `${px}px Anton, Impact, sans-serif`;
