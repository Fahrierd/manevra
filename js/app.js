import {
  dayNumber, dateOfDay, shortDate, msToNextDay, fmtCountdown, seedFor, store, officialResult,
  streak, gameStats, vibrate,
} from './core.js';
import { GAMES } from './registry.js';
import { sfx, stopAllLoops, isMuted, setMuted } from './audio.js';
import { online, submit, flush, board, getName, setName, pendingCount } from './scores.js';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const app = document.getElementById('app');
const APP_URL = location.origin + location.pathname.replace(/index\.html$/, '');
let current = null; // running game instance
let deferredInstall = null;

// double tap / double click must never zoom, select or fire things twice
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
['gesturestart', 'gesturechange'].forEach((ev) => document.addEventListener(ev, (e) => e.preventDefault(), { passive: false }));
let lastTouchEnd = 0;
document.addEventListener('touchend', (e) => {
  const now = Date.now();
  if (now - lastTouchEnd < 320 && !e.target.closest('input, textarea, select')) e.preventDefault();
  lastTouchEnd = now;
}, { passive: false });

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; });

// ---------- Router ----------
function route() {
  stopGame();
  closeSheets();
  const h = location.hash.replace(/^#\/?/, '');
  const [kind, id, extra] = h.split('/');
  const game = GAMES.find((g) => g.id === id);
  if (!getName()) return renderWelcome();
  if (kind === 'g' && game) return renderIntro(game);
  if (kind === 'skor') return renderScores(id);
  if (kind === 'p' && game) {
    const [dayStr, mode] = (extra || '').split('-');
    return startGame(game, +dayStr || dayNumber(), mode || 'daily');
  }
  renderHub();
}
window.addEventListener('hashchange', route);
function go(hash) { location.hash = hash; }

// ---------- FIRST LAUNCH ----------
function renderWelcome() {
  document.title = 'Manevra';
  app.innerHTML = `
  <div class="intro" style="--gc:#ff6b3d">
    <div class="icard welcome">
      <div class="logo" style="color:var(--ink);font-size:64px">MANEV<b>RA</b></div>
      <div class="tagline" style="margin:10px 0 18px">Her gün yeni parkur, sekiz oyun. Arkadaşlarınla aynı skor tablosunda yarış.</div>
      <label class="wl" for="nick0">Takma adın</label>
      <input id="nick0" class="winput" maxlength="16" autocomplete="nickname" autocapitalize="words" placeholder="örn. Fahri">
      <button class="btn btn-primary" id="go0" style="margin-top:12px">Başla</button>
      <div class="sub" style="margin-top:12px;font-size:12px;color:var(--muted)">Skor tablosunda bu adla görüneceksin. Ayarlar'dan değiştirebilirsin.</div>
    </div>
  </div>`;
  const inp = app.querySelector('#nick0');
  const go0 = () => {
    const v = inp.value.trim();
    if (!v) { inp.focus(); inp.classList.add('shake'); setTimeout(() => inp.classList.remove('shake'), 400); return; }
    setName(v); sfx.success(); route();
  };
  app.querySelector('#go0').onclick = go0;
  inp.onkeydown = (e) => { if (e.key === 'Enter') go0(); };
  setTimeout(() => inp.focus(), 100);
}

// ---------- HUB ----------
function renderHub() {
  document.title = 'Manevra';
  const today = dayNumber();
  const s = streak(GAMES);
  const doneCount = GAMES.filter((g) => officialResult(g, today)).length;
  app.innerHTML = `
  <div class="hub">
    <div class="hub-head">
      <div class="logo">MANEV<b>RA</b></div>
      <button class="icon-btn" id="settingsBtn" aria-label="Ayarlar">⚙︎</button>
    </div>
    <div class="hub-sub">Her gün yeni parkur. Sekiz manevra oyunu, internetsiz.</div>
    <div class="hub-meta">
      <span class="chip">#${today} · ${shortDate(new Date())}</span>
      <span class="chip ${s ? 'hot' : ''}">🔥 ${s} gün seri</span>
      <span class="chip">✓ ${doneCount}/${GAMES.length} bugün</span>
      <span class="chip" id="cd">Yenisi ${fmtCountdown(msToNextDay())}</span>
      <button class="chip hot" id="scoreBtn">🏆 Skor tablosu</button>
    </div>
    <div class="grid">
      ${GAMES.map((g) => {
        const r = officialResult(g, today);
        const e = store.result(g.id, today);
        const status = r ? `<div class="gcard-status done">✓ ${r.headline}</div>`
          : e ? `<div class="gcard-status todo">${e.attempts} deneme · devam</div>`
          : `<div class="gcard-status todo">Oyna →</div>`;
        return `<button class="gcard" data-id="${g.id}" style="--gc:${g.color}">
          <div class="gcard-art">${g.icon}</div>
          <div class="gcard-body">
            <div class="gcard-name">${g.name}</div>
            <div class="gcard-tag">${g.tagline}</div>
            ${status}
          </div>
        </button>`;
      }).join('')}
    </div>
    ${installBlock()}
    <div class="foot">Manevra · ${APP_URL.replace(/^https?:\/\//, '')}</div>
  </div>`;
  app.querySelectorAll('.gcard').forEach((b) => b.onclick = () => go(`/g/${b.dataset.id}`));
  app.querySelector('#settingsBtn').onclick = openSettings;
  app.querySelector('#scoreBtn').onclick = () => go('/skor');
  flush();
  const ib = app.querySelector('#installBtn');
  if (ib) ib.onclick = async () => { if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; ib.closest('.install').remove(); } };
}

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}
function installBlock() {
  if (isStandalone()) return '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (ios) return `<div class="install"><div>📲 <b>Telefona yükle:</b> Safari'de alttaki <b>Paylaş</b> düğmesine dokun, sonra <b>Ana Ekrana Ekle</b>. Bundan sonra internetsiz çalışır.</div></div>`;
  return `<div class="install"><div>📲 <b>Telefona yükle:</b> Uygulama gibi açılır ve internetsiz çalışır. Chrome menüsünden <b>Ana ekrana ekle</b> de olur.</div><button id="installBtn">Yükle</button></div>`;
}

// ---------- INTRO ----------
function renderIntro(game) {
  document.title = `${game.name} · Manevra`;
  const today = dayNumber();
  const seed = seedFor(game.id, today);
  const sc = game.scenario(seed, today);
  const e = store.result(game.id, today);
  const off = officialResult(game, today);
  const st = gameStats(game);
  app.innerHTML = `
  <div class="intro" style="--gc:${game.color}">
    <div class="icard">
      <div class="icard-top"><button class="back-link" id="back">← Manevra</button><span><button class="back-link" id="lbBtn">🏆 Liderlik</button> · <button class="back-link" id="statsBtn">İstatistik</button></span></div>
      <h1>${game.name}</h1>
      <div class="tagline">${game.tagline}</div>
      <div class="meta3">
        <div><small>${game.name.toUpperCase()}</small>#${today}</div>
        <div><small>TARİH</small>${shortDate(new Date())}</div>
        <div><small>YENİSİ</small><span id="cd">${fmtCountdown(msToNextDay())}</span></div>
      </div>
      <div class="scen"><b>${sc.title}</b><span>${sc.subtitle}</span><span>${e ? e.attempts : 0} deneme${game.dailyMode === 'first' ? ' · ilk bitirdiğin deneme sayılır' : ' · en iyisi sayılır'}</span></div>
      <button class="btn btn-primary" id="play">${off && game.dailyMode === 'first' ? 'Yeniden oyna' : (e ? 'Tekrar dene' : game.cta || 'Başla')}</button>
      <div class="row2">
        <button class="btn btn-ghost" id="practice">Pratik</button>
        <button class="btn btn-ghost" id="past">Geçmiş günler</button>
      </div>
      ${off ? `<div class="best-line"><span>Bugünkü sonucun</span><b>${off.headline}</b></div>
        <div class="row2"><button class="btn btn-dark" id="shareBtn">Paylaş</button><button class="btn btn-ghost" id="detailBtn">Detay</button></div>` : ''}
      ${st.best ? `<div class="best-line"><span>Tüm zamanların en iyisi</span><b>${st.best.headline}</b></div>` : ''}
      <div class="keys">${(game.keys || []).map(([k, l]) => `<div class="key"><kbd>${k}</kbd>${l}</div>`).join('')}</div>
      <details class="how" ${store.allResults(game.id).length ? '' : 'open'}><summary>Nasıl oynanır</summary><ul>${game.howTo.map((x) => `<li>${x}</li>`).join('')}</ul></details>
    </div>
  </div>`;
  app.querySelector('#back').onclick = () => go('/');
  app.querySelector('#play').onclick = () => go(`/p/${game.id}/${today}-daily`);
  app.querySelector('#practice').onclick = () => go(`/p/${game.id}/${Math.floor(Math.random() * 1e9) + 100000}-practice`);
  app.querySelector('#past').onclick = () => openPast(game);
  app.querySelector('#statsBtn').onclick = () => openStats(game);
  app.querySelector('#lbBtn').onclick = () => go(`/skor/${game.id}`);
  if (off) {
    app.querySelector('#shareBtn').onclick = () => share(game, today, off);
    app.querySelector('#detailBtn').onclick = () => showResult(game, today, off, { readonly: true });
  }
}

// countdown ticker
setInterval(() => {
  const cd = document.getElementById('cd');
  if (cd) cd.textContent = (cd.closest('.hub') ? 'Yenisi ' : '') + fmtCountdown(msToNextDay());
}, 30000);
// day rollover
let lastDay = dayNumber();
setInterval(() => { if (dayNumber() !== lastDay && !current) { lastDay = dayNumber(); route(); } }, 60000);

// ---------- SHEETS ----------
function sheet(html, onMount) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet">${html}</div>`;
  bg.addEventListener('pointerdown', (e) => { if (e.target === bg) bg.remove(); });
  document.body.appendChild(bg);
  onMount && onMount(bg.firstChild, () => bg.remove());
  return bg;
}
function closeSheets() { document.querySelectorAll('.sheet-bg').forEach((s) => s.remove()); }

function openPast(game) {
  const today = dayNumber();
  const items = [];
  for (let d = today - 1; d >= 1; d--) {
    const r = officialResult(game, d);
    const sc = game.scenario(seedFor(game.id, d), d);
    items.push(`<button class="day" data-d="${d}"><span><b>#${d}</b> · ${shortDate(dateOfDay(d))}<br><em>${sc.title}</em></span><span>${r ? r.headline : '—'}</span></button>`);
  }
  sheet(`<h2>Geçmiş günler</h2>
    ${items.length ? `<div class="days">${items.join('')}</div>` : `<div class="sub">Bugün ilk gün (#1). Yarından itibaren önceki günlerin parkurları burada birikecek.</div>`}
    <div style="height:10px"></div><button class="btn btn-ghost" data-close>Kapat</button>`, (el, close) => {
    el.querySelectorAll('.day').forEach((b) => b.onclick = () => { close(); go(`/p/${game.id}/${b.dataset.d}-past`); });
    el.querySelector('[data-close]').onclick = close;
  });
}

function openStats(game) {
  const st = gameStats(game);
  const rows = store.allResults(game.id).slice(-10).reverse().map((r) => {
    const o = game.dailyMode === 'first' ? r.first : r.best;
    return `<div class="day"><span><b>#${r.day}</b> · ${shortDate(dateOfDay(r.day))}</span><span>${o ? o.headline : '—'} · ${r.attempts} den.</span></div>`;
  }).join('');
  sheet(`<h2>${game.name} istatistik</h2>
    <div class="stats4">
      <div>${st.played}<small>GÜN</small></div>
      <div>${st.wins}<small>BAŞARI</small></div>
      <div>${st.streak}<small>SERİ</small></div>
      <div>${st.attempts}<small>DENEME</small></div>
    </div>
    ${st.best ? `<div class="best-line" style="margin-bottom:12px"><span>En iyi</span><b>${st.best.headline}</b></div>` : ''}
    <div class="days">${rows || '<div class="sub">Henüz oyun yok.</div>'}</div>
    <div style="height:10px"></div><button class="btn btn-ghost" data-close>Kapat</button>`, (el, close) => {
    el.querySelector('[data-close]').onclick = close;
  });
}

function openSettings() {
  const s = store.settings;
  sheet(`<h2>Ayarlar</h2>
    <label class="toggle"><span>Takma ad</span><input id="nm" maxlength="16" value="${esc(getName())}" style="width:140px;padding:8px 10px;border-radius:8px;border:2px solid var(--line);font-size:16px"></label>
    <label class="toggle"><span>Ses</span><input type="checkbox" id="snd" ${s.sound === false ? '' : 'checked'}></label>
    <label class="toggle"><span>Titreşim</span><input type="checkbox" id="hap" ${s.haptics === false ? '' : 'checked'}></label>
    <label class="toggle"><span>3D grafik kalitesi</span>
      <select id="q"><option value="high">Yüksek</option><option value="low">Düşük (pil dostu)</option></select></label>
    <label class="toggle"><span>Hayalet araç</span><input type="checkbox" id="gh" ${s.ghosts === false ? '' : 'checked'}></label>
    <div class="sub" style="margin-top:14px">Sonuçların bu cihazda saklanır. Oyunlar internetsiz çalışır; yeni sürüm gelince internete bağlandığında kendini günceller.</div>
    <button class="btn btn-ghost" data-close>Kapat</button>`, (el, close) => {
    el.querySelector('#q').value = s.quality || 'high';
    el.querySelector('#hap').onchange = (e) => store.setSetting('haptics', e.target.checked);
    el.querySelector('#snd').onchange = (e) => setMuted(!e.target.checked);
    el.querySelector('#nm').onchange = (e) => { if (e.target.value.trim()) { setName(e.target.value); toast('Ad kaydedildi'); } };
    el.querySelector('#gh').onchange = (e) => store.setSetting('ghosts', e.target.checked);
    el.querySelector('#q').onchange = (e) => store.setSetting('quality', e.target.value);
    el.querySelector('[data-close]').onclick = close;
  });
}

// ---------- PLAY ----------
function stopGame() {
  if (current) { try { current.destroy(); } catch (e) { console.error(e); } current = null; }
  stopAllLoops();
}

function startGame(game, day, mode) {
  stopGame();
  const today = dayNumber();
  if (mode === 'daily' && day !== today) day = today;
  const seed = mode === 'practice' ? day : seedFor(game.id, day);
  const recDay = mode === 'practice' ? null : day;
  document.title = `${game.name} #${recDay ?? 'Pratik'}`;
  app.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'play';
  app.appendChild(root);
  const sc = game.scenario(seed, day);

  const top = document.createElement('div');
  top.className = 'topbar';
  top.innerHTML = `<div class="grp"><button class="tb" data-a="back">← Geri</button><span class="tb title">${mode === 'practice' ? 'Pratik' : '#' + day} · ${sc.title}</span></div><div class="grp" id="tbr"></div>`;
  root.appendChild(top);
  top.querySelector('[data-a=back]').onclick = () => go(`/g/${game.id}`);
  const tbr = top.querySelector('#tbr');

  let attemptCounted = false;
  const ctx = {
    seed, day, mode, scenario: sc,
    settings: store.settings,
    ghost: recDay && store.settings.ghosts !== false ? store.ghost(game.id, recDay) : null,
    addTopButton(label, fn) {
      const b = document.createElement('button');
      b.className = 'tb'; b.textContent = label;
      b.onclick = (e) => { e.stopPropagation(); fn(b); };
      tbr.appendChild(b);
      return b;
    },
    // game calls when an attempt actually begins (first input)
    attemptStarted() {
      if (attemptCounted) return;
      attemptCounted = true;
      if (recDay) store.addAttempt(game.id, recDay);
    },
    finish(result) {
      result.better ||= game.better;
      result.at = Date.now();
      if (mode === 'past') result.late = true;
      vibrate(result.success ? [30, 40, 30] : 120);
      if (result.success) sfx.success(); else sfx.fail();
      let improved = false, entry = null;
      if (recDay) {
        if (!attemptCounted) ctx.attemptStarted();
        ({ improved, entry } = store.record(game.id, recDay, result, mode));
        if (improved && result.ghost) store.setGhost(game.id, recDay, result.ghost);
        const official = game.dailyMode === 'first' ? entry.first === result : improved;
        if (official) submit(game, recDay, result);
      }
      delete result.ghost;
      setTimeout(() => showResult(game, recDay, result, { entry, improved, mode, retry: () => restart() }), result.delay ?? 600);
    },
    exit() { go(`/g/${game.id}`); },
  };
  const restart = () => {
    closeSheets();
    attemptCounted = false;
    if (current) { try { current.destroy(); } catch {} }
    root.querySelectorAll(':scope > :not(.topbar)').forEach((n) => n.remove());
    tbr.innerHTML = '';
    ctx.ghost = recDay && store.settings.ghosts !== false ? store.ghost(game.id, recDay) : null;
    stopAllLoops();
    current = game.create(root, ctx);
    ctx.addTopButton(isMuted() ? '🔇' : '🔊', (b) => { setMuted(!isMuted()); b.textContent = isMuted() ? '🔇' : '🔊'; });
    ctx.addTopButton('Yeniden', () => restart());
  };
  ctx.restart = restart;
  restart();
}

function showResult(game, day, result, opts = {}) {
  const off = day ? officialResult(game, day) : null;
  const isPractice = !day;
  const title = result.success ? (result.title || 'Tamam!') : (result.title || 'Olmadı');
  const best = opts.entry && opts.entry.best;
  sheet(`
    <h2>${title}</h2>
    <div class="big">${result.headline}</div>
    <div class="sub">${result.subline || ''}${opts.improved && !opts.readonly && opts.entry?.attempts > 1 ? ' · <b style="color:var(--ok)">Yeni en iyi!</b>' : ''}</div>
    <div class="dl">${(result.details || []).map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join('')}</div>
    ${!isPractice && off && !opts.readonly ? `<div class="best-line" style="margin-bottom:10px"><span>Günün sonucu (${game.dailyMode === 'first' ? 'ilk deneme' : 'en iyi'})</span><b>${off.headline}</b></div>` : ''}
    ${!isPractice && online() && !opts.readonly ? `<div id="rankBox" class="best-line" style="margin-bottom:10px;display:block"></div>` : ''}
    ${!isPractice ? `<div class="share-pre">${shareText(game, day, off || result)}</div>` : ''}
    <div class="row2">
      ${!isPractice ? '<button class="btn btn-primary" data-share>Paylaş</button>' : ''}
      ${opts.retry ? '<button class="btn btn-dark" data-retry>Tekrar</button>' : ''}
    </div>
    <div class="row2">
      <button class="btn btn-ghost" data-menu>${game.name} menü</button>
      <button class="btn btn-ghost" data-hub>Tüm oyunlar</button>
    </div>`, (el, close) => {
    el.querySelector('[data-share]')?.addEventListener('click', () => share(game, day, off || result));
    const rb = el.querySelector('#rankBox');
    if (rb) fillRank(rb, game, day);
    el.querySelector('[data-retry]')?.addEventListener('click', () => { close(); opts.retry(); });
    el.querySelector('[data-menu]').onclick = () => { close(); go(`/g/${game.id}`); };
    el.querySelector('[data-hub]').onclick = () => { close(); go('/'); };
  });
}

// ---------- SCOREBOARD ----------
function nameForm(onDone) {
  return `<div class="namebox"><span>Tabloda görünecek takma adın:</span><div class="namerow"><input id="nick" maxlength="16" placeholder="örn. Fahri" value="${esc(getName())}"><button class="btn btn-primary" id="nickOk" style="width:auto;padding:12px 16px">Kaydet</button></div></div>`;
}
function bindName(el, after) {
  const b = el.querySelector('#nickOk');
  if (!b) return;
  b.onclick = () => { const v = el.querySelector('#nick').value; if (!v.trim()) return; setName(v); toast('Kaydedildi'); after && after(); };
}
function boardRows(rows, game) {
  if (!rows.length) return '<div class="sub">Bugün henüz kimse bitirmedi. İlk sen ol!</div>';
  const medal = ['🥇', '🥈', '🥉'];
  return `<div class="lb">${rows.slice(0, 50).map((r, i) => `<div class="lbr${r.me ? ' me' : ''}"><span class="lbn">${medal[i] || i + 1}</span><span class="lbname">${esc(r.name)}${r.me ? ' (sen)' : ''}</span><b>${esc(r.headline)}</b></div>`).join('')}</div>`;
}
async function fillRank(box, game, day) {
  if (!getName()) {
    box.innerHTML = nameForm();
    bindName(box, () => { box.innerHTML = 'Gönderiliyor…'; setTimeout(() => fillRank(box, game, day), 900); });
    return;
  }
  box.textContent = 'Sıralama yükleniyor…';
  await flush();
  try {
    const rows = await board(game, day);
    const i = rows.findIndex((r) => r.me);
    box.innerHTML = i >= 0 ? `<b style="font-size:16px">Bugün ${i + 1}. sıradasın</b> · ${rows.length} kişi oynadı` : `${rows.length} kişi oynadı · sonucun sıraya girince görünecek`;
  } catch {
    box.textContent = pendingCount() ? 'İnternet yok: sonucun bağlanınca tabloya gönderilecek.' : 'Tablo şu an yüklenemedi.';
  }
}
async function renderScores(gameId) {
  const today = dayNumber();
  const game = GAMES.find((g) => g.id === gameId) || GAMES[0];
  document.title = 'Skor tablosu · Manevra';
  app.innerHTML = `
  <div class="hub">
    <div class="hub-head"><div class="logo" style="font-size:42px">SKOR <b>TABLOSU</b></div><button class="icon-btn" id="back" aria-label="Geri">←</button></div>
    <div class="hub-sub">#${today} · ${shortDate(new Date())} · herkes aynı parkuru oynuyor</div>
    <div class="tabs">${GAMES.map((g) => `<button class="chip${g.id === game.id ? ' hot' : ''}" data-g="${g.id}">${g.name}</button>`).join('')}</div>
    <div class="icard" style="max-width:none;margin-top:12px">
      <h2 class="lbtitle">${game.name} · bugün</h2>
      <div id="board"></div>
    </div>
    <div class="icard" style="max-width:none;margin-top:12px">
      <h2 class="lbtitle">Senin sonuçların</h2>
      <div id="mine"></div>
    </div>
  </div>`;
  app.querySelector('#back').onclick = () => go('/');
  app.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => go(`/skor/${b.dataset.g}`));
  // my results
  const mine = store.allResults(game.id).slice(-14).reverse().map((r) => {
    const o = game.dailyMode === 'first' ? r.first : r.best;
    return `<div class="day"><span><b>#${r.day}</b> · ${shortDate(dateOfDay(r.day))}</span><span>${o ? esc(o.headline) : '—'}</span></div>`;
  }).join('');
  const st = gameStats(game);
  app.querySelector('#mine').innerHTML = (st.best ? `<div class="best-line" style="margin:0 0 10px"><span>En iyin</span><b>${esc(st.best.headline)}</b></div>` : '') + (mine ? `<div class="days">${mine}</div>` : '<div class="sub">Henüz bu oyunu oynamadın.</div>');
  // online board
  const bd = app.querySelector('#board');
  if (!online()) {
    const off = officialResult(game, today);
    bd.innerHTML = `<div class="sub">Online tablo henüz bağlanmadı. Bağlanınca arkadaşlarınla aynı tabloda görüneceksin.</div>${off ? `<div class="best-line"><span>Bugünkü sonucun</span><b>${esc(off.headline)}</b></div>` : ''}`;
    return;
  }
  if (!getName()) { bd.innerHTML = nameForm(); bindName(bd, () => renderScores(game.id)); return; }
  bd.innerHTML = '<div class="sub">Yükleniyor…</div>';
  await flush();
  try {
    const rows = await board(game, today);
    bd.innerHTML = boardRows(rows, game) + `<div class="sub" style="margin-top:10px">Adın: <b>${esc(getName())}</b> · <a href="#" id="chg">değiştir</a></div>`;
    bd.querySelector('#chg').onclick = (e) => { e.preventDefault(); bd.innerHTML = nameForm(); bindName(bd, () => renderScores(game.id)); };
  } catch {
    bd.innerHTML = `<div class="sub">Tablo yüklenemedi (internet yok olabilir).${pendingCount() ? ' Bekleyen sonuçların bağlanınca gönderilecek.' : ''}</div>`;
  }
}

function shareText(game, day, r) {
  return `MANEVRA · ${game.name} #${day}\n${r.share || r.headline}\n${APP_URL}`;
}
async function share(game, day, r) {
  const text = shareText(game, day, r);
  try {
    if (navigator.share && /mobi|iphone|android/i.test(navigator.userAgent)) { await navigator.share({ text }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Panoya kopyalandı'); }
  catch { toast('Kopyalanamadı'); }
}
export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1800);
}

// ---------- Service worker ----------
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

route();
