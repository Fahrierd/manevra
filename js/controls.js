// On-screen touch controls + keyboard, shared by all games.
import { clamp } from './core.js';

/*
  spec = {
    steer: 'arrows' | 'wheel' | null,
    buttons: [{ id, label, sub, key, hold:true|false, onPress, color, big }],   // right side stack
    leftButtons: [...]  // optional, bottom-left stack (when steer is null)
    sliders: [{ id, side:'left'|'right', label, min, max, value, spring:null|number, keysUp, keysDown, horizontal }]
  }
  Returns object: state = { steer, held:{id:bool}, sliders:{id:value} }, destroy()
*/
export function createControls(root, spec) {
  const el = document.createElement('div');
  el.className = 'ctl-layer';
  root.appendChild(el);
  const state = { steer: 0, held: {}, sliders: {}, wheelAngle: 0 };
  const keys = new Set();
  const cleanups = [];

  // --- Steering ---
  let steerTouch = 0; // from arrows
  let holdWheel = null;
  if (spec.steer === 'arrows' || spec.steer === 'hold') {
    const wrap = div('ctl-arrows');
    const l = div('ctl-btn ctl-arrow', '◀');
    const r = div('ctl-btn ctl-arrow', '▶');
    wrap.append(l, r);
    el.appendChild(wrap);
    let lp = false, rp = false;
    holdable(l, (v) => { lp = v; steerTouch = (rp ? 1 : 0) - (lp ? 1 : 0); });
    holdable(r, (v) => { rp = v; steerTouch = (rp ? 1 : 0) - (lp ? 1 : 0); });
    if (spec.steer === 'hold') {
      // small non-interactive wheel that shows the current steering angle
      holdWheel = div('ctl-wheel-mini');
      holdWheel.innerHTML = `<svg viewBox="-50 -50 100 100"><circle r="42" fill="none" stroke="currentColor" stroke-width="10"/><circle r="9" fill="currentColor"/><path d="M-38 4 L-9 4 M9 4 L38 4 M0 9 L0 38" stroke="currentColor" stroke-width="9" stroke-linecap="round"/><circle cx="0" cy="-42" r="7" fill="#ff6b3d"/></svg>`;
      el.appendChild(holdWheel);
    }
  } else if (spec.steer === 'wheel') {
    const wrap = div('ctl-wheel-wrap');
    const wheel = document.createElement('div');
    wheel.className = 'ctl-wheel';
    wheel.innerHTML = `<svg viewBox="-50 -50 100 100"><circle r="44" fill="none" stroke="currentColor" stroke-width="9"/><circle r="9" fill="currentColor"/><path d="M-40 4 L-9 4 M9 4 L40 4 M0 9 L0 40" stroke="currentColor" stroke-width="8" stroke-linecap="round"/><circle cx="0" cy="-44" r="5" fill="#ff6b3d"/></svg>`;
    wrap.appendChild(wheel);
    const center = div('ctl-wheel-center', 'ORTALA');
    wrap.appendChild(center);
    el.appendChild(wrap);
    const MAX = Math.PI * 1.5; // 270° lock to lock each side
    let active = null, lastA = 0;
    const angleOf = (e) => {
      const b = wheel.getBoundingClientRect();
      return Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2));
    };
    on(wheel, 'pointerdown', (e) => {
      active = e.pointerId; lastA = angleOf(e);
      wheel.setPointerCapture(e.pointerId); e.preventDefault();
    });
    on(wheel, 'pointermove', (e) => {
      if (e.pointerId !== active) return;
      const a = angleOf(e);
      let d = a - lastA;
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      lastA = a;
      state.wheelAngle = clamp(state.wheelAngle + d, -MAX, MAX);
    });
    const up = (e) => { if (e.pointerId === active) active = null; };
    on(wheel, 'pointerup', up); on(wheel, 'pointercancel', up);
    on(center, 'pointerdown', (e) => { e.preventDefault(); state.wheelAngle = 0; });
    state._wheel = { wheel, MAX, isActive: () => active !== null };
  }

  // --- Sliders ---
  for (const s of spec.sliders || []) {
    const wrap = div(`ctl-slider ctl-slider-${s.side || 'left'}${s.horizontal ? ' horiz' : ''}`);
    const track = div('ctl-slider-track');
    const knob = div('ctl-slider-knob');
    const lab = div('ctl-slider-label', s.label || '');
    track.appendChild(knob);
    wrap.append(lab, track);
    el.appendChild(wrap);
    state.sliders[s.id] = s.value ?? 0;
    let act = null;
    const setFrom = (e) => {
      const b = track.getBoundingClientRect();
      let t = s.horizontal ? (e.clientX - b.left) / b.width : 1 - (e.clientY - b.top) / b.height;
      t = clamp(t, 0, 1);
      state.sliders[s.id] = s.min + (s.max - s.min) * t;
    };
    on(track, 'pointerdown', (e) => { act = e.pointerId; track.setPointerCapture(act); setFrom(e); e.preventDefault(); });
    on(track, 'pointermove', (e) => { if (e.pointerId === act) setFrom(e); });
    const up = (e) => { if (e.pointerId === act) act = null; };
    on(track, 'pointerup', up); on(track, 'pointercancel', up);
    s._render = () => {
      const t = (state.sliders[s.id] - s.min) / (s.max - s.min);
      if (s.horizontal) knob.style.left = `${t * 100}%`; else knob.style.bottom = `${t * 100}%`;
    };
    s._active = () => act !== null;
  }

  // --- Buttons ---
  const mkStack = (list, cls) => {
    if (!list || !list.length) return;
    const stack = div(cls);
    for (const b of list) {
      const btn = div(`ctl-btn ctl-act${b.big ? ' big' : ''}`);
      btn.innerHTML = `<span>${b.label}</span>${b.sub ? `<small>${b.sub}</small>` : ''}`;
      if (b.color) btn.style.setProperty('--c', b.color);
      b._el = btn;
      stack.appendChild(btn);
      if (b.hold !== false) holdable(btn, (v) => { state.held[b.id] = v; if (v && b.onPress) b.onPress(); });
      else on(btn, 'pointerdown', (e) => { e.preventDefault(); const t = performance.now(); if (t - (b._last || 0) < 350) return; b._last = t; b.onPress && b.onPress(); btn.classList.add('flash'); setTimeout(() => btn.classList.remove('flash'), 120); });
    }
    el.appendChild(stack);
  };
  mkStack(spec.buttons, 'ctl-stack ctl-right');
  mkStack(spec.leftButtons, 'ctl-stack ctl-left');

  // --- Keyboard ---
  const allBtns = [...(spec.buttons || []), ...(spec.leftButtons || [])];
  const kd = (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    keys.add(k);
    for (const b of allBtns) {
      if (b.key && b.key.split(' ').includes(k)) {
        if (b.hold !== false) state.held[b.id] = true;
        b.onPress && b.onPress();
        e.preventDefault();
      }
    }
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  };
  const ku = (e) => {
    const k = e.key.toLowerCase();
    keys.delete(k);
    for (const b of allBtns) if (b.key && b.key.split(' ').includes(k) && b.hold !== false) state.held[b.id] = false;
  };
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  cleanups.push(() => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); });
  const blur = () => { keys.clear(); for (const k in state.held) state.held[k] = false; };
  window.addEventListener('blur', blur);
  cleanups.push(() => window.removeEventListener('blur', blur));

  // Called each frame by the game
  state.update = (dt) => {
    const kl = keys.has('a') || keys.has('arrowleft');
    const kr = keys.has('d') || keys.has('arrowright');
    const kSteer = (kr ? 1 : 0) - (kl ? 1 : 0);
    if (spec.steer === 'wheel') {
      const w = state._wheel;
      if (kSteer) state.wheelAngle = clamp(state.wheelAngle + kSteer * dt * 4.5, -w.MAX, w.MAX);
      state.steer = state.wheelAngle / w.MAX;
      w.wheel.style.transform = `rotate(${state.wheelAngle}rad)`;
    } else if (spec.steer === 'hold') {
      // steer while a button/key is held, return to center when released
      const want = clamp(steerTouch + kSteer, -1, 1);
      const rate = want === 0 ? (spec.returnRate ?? 2.2) : Math.sign(want) !== Math.sign(state.steer) && state.steer !== 0 ? 3.0 : (spec.steerRate ?? 1.4);
      state.steer += clamp(want - state.steer, -rate * dt, rate * dt);
      holdWheel.style.transform = `rotate(${state.steer * 150}deg)`;
    } else if (spec.steer === 'arrows') {
      state.steer = clamp(steerTouch + kSteer, -1, 1);
    } else {
      state.steer = kSteer;
    }
    for (const s of spec.sliders || []) {
      const up = (s.keysUp || []).some((k) => keys.has(k));
      const dn = (s.keysDown || []).some((k) => keys.has(k));
      const rate = (s.max - s.min) * (s.keyRate || 0.8);
      if (up) state.sliders[s.id] = Math.min(s.max, state.sliders[s.id] + rate * dt);
      if (dn) state.sliders[s.id] = Math.max(s.min, state.sliders[s.id] - rate * dt);
      if (s.spring != null && !s._active() && !up && !dn) {
        state.sliders[s.id] += (s.spring - state.sliders[s.id]) * Math.min(1, dt * 6);
      }
      s._render();
    }
  };
  state.key = (k) => keys.has(k);
  state.setLabel = (id, label) => {
    const b = allBtns.find((x) => x.id === id);
    if (b) b._el.querySelector('span').textContent = label;
  };
  state.setActive = (id, on) => {
    const b = allBtns.find((x) => x.id === id);
    if (b) b._el.classList.toggle('on', !!on);
  };
  state.destroy = () => { cleanups.forEach((f) => f()); el.remove(); };
  state.el = el;
  return state;

  function div(cls, text) {
    const d = document.createElement('div');
    d.className = cls;
    if (text != null) d.textContent = text;
    return d;
  }
  function on(t, ev, fn) {
    t.addEventListener(ev, fn, { passive: false });
    cleanups.push(() => t.removeEventListener(ev, fn));
  }
  function holdable(t, set) {
    const ids = new Set();
    on(t, 'pointerdown', (e) => { e.preventDefault(); ids.add(e.pointerId); t.setPointerCapture(e.pointerId); t.classList.add('on'); set(true); });
    const up = (e) => { if (!ids.delete(e.pointerId)) return; if (!ids.size) { t.classList.remove('on'); set(false); } };
    on(t, 'pointerup', up); on(t, 'pointercancel', up); on(t, 'lostpointercapture', up);
  }
}
