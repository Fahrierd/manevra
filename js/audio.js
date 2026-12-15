// Manevra audio: every sound is synthesized with WebAudio (no files, works offline).
import { store } from './core.js';

let ctx = null, master = null, noiseBuf = null;
const loops = new Set();

export function isMuted() { return store.settings.sound === false; }
export function setMuted(m) {
  store.setSetting('sound', !m);
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.05);
}

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = isMuted() ? 0 : 0.8;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}
// iOS / Chrome need a user gesture before audio can start
const unlock = () => {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c) {
    const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource();
    s.buffer = b; s.connect(c.destination); s.start(0);
  }
};
['pointerdown', 'keydown', 'touchend'].forEach((e) => window.addEventListener(e, unlock, { passive: true }));
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else ctx.resume();
});

function now() { return ctx ? ctx.currentTime : 0; }
function tone({ f = 440, f2 = null, type = 'sine', t = 0, dur = 0.15, vol = 0.3, attack = 0.005 }) {
  if (!ensure() || isMuted()) return;
  const o = ctx.createOscillator(), gn = ctx.createGain();
  const t0 = now() + t;
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  gn.gain.setValueAtTime(0.0001, t0);
  gn.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(gn); gn.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise({ t = 0, dur = 0.2, vol = 0.3, freq = 1000, q = 1, type = 'lowpass', sweep = null }) {
  if (!ensure() || isMuted()) return;
  const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), gn = ctx.createGain();
  const t0 = now() + t;
  s.buffer = noiseBuf;
  fl.type = type; fl.frequency.setValueAtTime(freq, t0); fl.Q.value = q;
  if (sweep) fl.frequency.exponentialRampToValueAtTime(sweep, t0 + dur);
  gn.gain.setValueAtTime(vol, t0);
  gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(fl); fl.connect(gn); gn.connect(master);
  s.start(t0, Math.random()); s.stop(t0 + dur + 0.05);
}

export const sfx = {
  click() { tone({ f: 900, dur: 0.05, vol: 0.12, type: 'triangle' }); },
  tick() { tone({ f: 1400, dur: 0.04, vol: 0.1, type: 'square' }); },
  beep(f = 880) { tone({ f, dur: 0.12, vol: 0.22, type: 'square' }); },
  checkpoint() { tone({ f: 988, dur: 0.1, vol: 0.2, type: 'triangle' }); tone({ f: 1319, t: 0.09, dur: 0.16, vol: 0.2, type: 'triangle' }); },
  countdown(last = false) { tone({ f: last ? 1046 : 523, dur: last ? 0.4 : 0.15, vol: 0.25, type: 'square' }); },
  success() { [523, 659, 784, 1046].forEach((f, i) => tone({ f, t: i * 0.09, dur: 0.22, vol: 0.2, type: 'triangle' })); },
  fail() { [392, 330, 262].forEach((f, i) => tone({ f, t: i * 0.14, dur: 0.25, vol: 0.2, type: 'sawtooth' })); },
  bump(strength = 1) { noise({ dur: 0.25, vol: 0.5 * strength, freq: 380, sweep: 90 }); tone({ f: 90, f2: 45, dur: 0.2, vol: 0.4 * strength, type: 'sine' }); },
  crash() { noise({ dur: 0.7, vol: 0.6, freq: 1400, sweep: 120 }); tone({ f: 70, f2: 35, dur: 0.6, vol: 0.5 }); },
  cone() { tone({ f: 620, f2: 380, dur: 0.12, vol: 0.18, type: 'triangle' }); noise({ dur: 0.08, vol: 0.15, freq: 2500, type: 'bandpass' }); },
  clank() { tone({ f: 220, dur: 0.18, vol: 0.25, type: 'square' }); tone({ f: 660, dur: 0.12, vol: 0.12, type: 'triangle' }); noise({ dur: 0.1, vol: 0.25, freq: 3000, type: 'bandpass', q: 3 }); },
  thud() { tone({ f: 120, f2: 60, dur: 0.18, vol: 0.35 }); noise({ dur: 0.12, vol: 0.2, freq: 500 }); },
  whoosh() { noise({ dur: 0.45, vol: 0.25, freq: 400, sweep: 2500, type: 'bandpass', q: 0.8 }); },
  horn() { tone({ f: 233, dur: 0.5, vol: 0.18, type: 'sawtooth' }); tone({ f: 294, dur: 0.5, vol: 0.14, type: 'sawtooth' }); },
  chirp() { tone({ f: 800, f2: 1200, dur: 0.06, vol: 0.1, type: 'sine' }); },
  touchdown(soft = true) { noise({ dur: soft ? 0.25 : 0.4, vol: soft ? 0.25 : 0.5, freq: 900, sweep: 200 }); if (!soft) tone({ f: 80, f2: 40, dur: 0.3, vol: 0.4 }); },
  step() { noise({ dur: 0.05, vol: 0.12, freq: 700, type: 'bandpass', q: 1.5 }); },
  heart() { tone({ f: 60, f2: 40, dur: 0.12, vol: 0.3 }); tone({ f: 55, f2: 38, t: 0.16, dur: 0.12, vol: 0.22 }); },
  callout(n) { tone({ f: 660, dur: 0.07, vol: 0.12, type: 'square' }); void n; },
};

/*
  Continuous sounds. Each returns { set(params), stop() }.
  engine: set({ rpm: 0..1, load: 0..1 })
*/
export function loop(kind) {
  if (!ensure()) return { set() {}, stop() {} };
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(master);
  const nodes = [];
  let api;
  if (kind === 'engine' || kind === 'truck' || kind === 'forklift') {
    const base = kind === 'engine' ? 55 : kind === 'truck' ? 38 : 48;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter();
    o1.type = 'sawtooth'; o2.type = 'square';
    lp.type = 'lowpass'; lp.frequency.value = 500; lp.Q.value = 2;
    const g2 = ctx.createGain(); g2.gain.value = 0.35;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(out);
    o1.start(); o2.start();
    nodes.push(o1, o2);
    api = {
      set({ rpm = 0, load = 0 }) {
        const t = ctx.currentTime;
        const f = base * (1 + rpm * (kind === 'engine' ? 3.2 : 1.6));
        o1.frequency.setTargetAtTime(f, t, 0.05);
        o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
        lp.frequency.setTargetAtTime(350 + load * 1400 + rpm * 900, t, 0.05);
        out.gain.setTargetAtTime(0.05 + load * 0.08 + rpm * 0.05, t, 0.08);
      },
    };
  } else if (kind === 'wind' || kind === 'jet') {
    const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter();
    s.buffer = noiseBuf; s.loop = true;
    bp.type = kind === 'jet' ? 'highpass' : 'bandpass'; bp.frequency.value = 800; bp.Q.value = 0.6;
    s.connect(bp); bp.connect(out); s.start();
    nodes.push(s);
    let whine = null;
    if (kind === 'jet') {
      whine = ctx.createOscillator(); whine.type = 'sine';
      const wg = ctx.createGain(); wg.gain.value = 0.04;
      whine.connect(wg); wg.connect(out); whine.start(); nodes.push(whine);
    }
    api = {
      set({ level = 0, pitch = 0.5 }) {
        const t = ctx.currentTime;
        bp.frequency.setTargetAtTime(300 + pitch * 2500, t, 0.1);
        out.gain.setTargetAtTime(level * 0.18, t, 0.15);
        if (whine) whine.frequency.setTargetAtTime(900 + pitch * 2600, t, 0.2);
      },
    };
  } else if (kind === 'motor') { // crane motor
    const o = ctx.createOscillator(), lp = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = 90;
    lp.type = 'lowpass'; lp.frequency.value = 600;
    o.connect(lp); lp.connect(out); o.start(); nodes.push(o);
    api = {
      set({ level = 0, pitch = 0 }) {
        const t = ctx.currentTime;
        o.frequency.setTargetAtTime(80 + pitch * 90, t, 0.08);
        out.gain.setTargetAtTime(level * 0.09, t, 0.08);
      },
    };
  } else if (kind === 'reverse') { // reversing beeper
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 1150;
    const g = ctx.createGain(); g.gain.value = 0;
    o.connect(g); g.connect(out); o.start(); nodes.push(o);
    let on = false, timer = null;
    out.gain.value = 0.07;
    api = {
      set({ active = false }) {
        if (active === on) return;
        on = active;
        clearInterval(timer);
        if (on) {
          const pulse = () => { const t = ctx.currentTime; g.gain.setValueAtTime(1, t); g.gain.setValueAtTime(0, t + 0.28); };
          pulse(); timer = setInterval(pulse, 560);
        } else g.gain.setValueAtTime(0, ctx.currentTime);
      },
    };
    nodes.push({ stop() { clearInterval(timer); } });
  } else {
    api = { set() {} };
  }
  const handle = {
    set: (p) => { try { api.set(p); } catch {} },
    stop() {
      try { out.gain.setTargetAtTime(0, ctx.currentTime, 0.05); } catch {}
      setTimeout(() => { nodes.forEach((n) => { try { n.stop(); } catch {} }); try { out.disconnect(); } catch {} }, 200);
      loops.delete(handle);
    },
  };
  loops.add(handle);
  return handle;
}
export function stopAllLoops() { [...loops].forEach((l) => l.stop()); }
