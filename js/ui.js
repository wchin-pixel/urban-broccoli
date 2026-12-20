// ============================================================
//  UI — save data, menus, upgrade shop, tuning panel, input, main loop.
// ============================================================
// config key bumped to v3 when the coin economy moved to whole numbers (old tuning would break it)
const CFG_KEY = 'gunrunner.config.v3', SAVE_KEY = 'gunrunner.save.v2';
const clone = o => JSON.parse(JSON.stringify(o));
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function freshSave() { return { v: 3, coins: 0, up: {}, maxRegion: 0, snaps: {}, stats: { time: 0, runs: 0, deaths: 0, kills: 0, bosses: 0, coins: 0 } }; }
function loadSave() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && (s.v === 2 || s.v === 3)) { const f = freshSave(); return migrate(Object.assign(f, s, { stats: Object.assign(f.stats, s.stats) })); } } catch (e) {}
  return freshSave();
}
// v2 saves counted fractional coins at 1/28.6 of today's scale (upgrades cost 28.6× more now)
function migrate(s) { if (s.v === 2) { s.coins = Math.round(s.coins * 28.6); s.stats.coins = Math.round(s.stats.coins * 28.6); s.v = 3; } return s; }
function saveGame() { if (Sim.on) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
function loadConfig() { const c = clone(DEFAULTS); try { const s = JSON.parse(localStorage.getItem(CFG_KEY)); if (s && typeof s === 'object') Object.assign(c, s); } catch (e) {} return c; }
function saveConfig() { try { localStorage.setItem(CFG_KEY, JSON.stringify(C)); } catch (e) {} }
C = loadConfig(); S = loadSave();
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}

const keys = { left: false, right: false };
let menu = 'main', shopFrom = 'main', soundFrom = 'main', resetArm = false;
const ui$ = $('ui'), pauseBtn = $('pauseBtn');
const hm = t => { const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60); return h ? h + 'h ' + m + 'm' : m + 'm ' + Math.floor(t % 60) + 's'; };
const regLabel = n => 'Region ' + (n % NREG + 1) + ' · ' + regionOf(n).name + (loopOf(n) ? ' (Loop ' + (loopOf(n) + 1) + ')' : '');

// ---------- menus ----------
const MENUS = {
  main: () => `
    <h1>GUN RUNNER</h1>
    <p class="sub">One very long road · ${NREG} regions, then it loops harder</p>
    <div class="coins">● ${fmt(S.coins)}</div>
    <button class="pri" data-act="continue">Continue · ${esc(regLabel(S.maxRegion))}</button>
    <button data-act="regions">Choose region</button>
    <button data-act="shop">Upgrades</button>
    <button data-act="stats">Stats &amp; save</button>
    <button data-act="sound">Sound</button>
    <p class="hint">Drag or A/D to steer. You fire automatically. Shoot gates to raise their numbers, break barrels (the same gun twice = dual wield), grab the coins, wipe out hordes, beat the boss — the road keeps going.</p>`,
  regions: () => `
    <h2>Choose region</h2>
    <p class="sub">Each region restarts with the gun, dual-wield level and gate bonuses you carried into it last time.</p>
    <div class="list">${Array.from({ length: S.maxRegion + 1 }, (_, n) => `<button data-act="start" data-n="${n}">${esc(regLabel(n))}</button>`).reverse().join('')}</div>
    <button data-act="back">Back</button>`,
  shop: () => `
    <h2>Upgrades</h2>
    <div class="coins">● ${fmt(S.coins)}</div>
    <div class="list">${UPGRADES.map(u => {
      const l = S.up[u.k] || 0, max = l >= u.max, c = upCost(u, l);
      return `<div class="up"><div><b>${esc(u.name)}</b> <span class="lv">Lv ${l}${max ? ' · MAX' : ''}</span><br><span class="dim">${esc(u.txt(l))}${max ? '' : ' → ' + esc(u.txt(l + 1))}</span></div>
        <button data-act="buy" data-k="${u.k}" ${max || S.coins < c ? 'disabled' : ''}>${max ? 'MAX' : '● ' + fmt(c)}</button></div>`;
    }).join('')}</div>
    <button class="pri" data-act="back">Done</button>`,
  stats: () => `
    <h2>Stats &amp; save</h2>
    <table class="kv">
      <tr><td>Play time</td><td>${hm(S.stats.time)}</td></tr>
      <tr><td>Furthest</td><td>${esc(regLabel(S.maxRegion))}</td></tr>
      <tr><td>Runs / deaths</td><td>${S.stats.runs} / ${S.stats.deaths}</td></tr>
      <tr><td>Bosses beaten</td><td>${S.stats.bosses}</td></tr>
      <tr><td>Kills</td><td>${fmt(S.stats.kills)}</td></tr>
      <tr><td>Coins earned</td><td>${fmt(S.stats.coins)}</td></tr>
    </table>
    <p class="sub">Save code — copy it to move progress between devices or browsers.</p>
    <textarea id="saveCode" spellcheck="false"></textarea>
    <div class="row2"><button data-act="copySave">Copy</button><button data-act="loadSave">Load code</button></div>
    <p id="saveMsg" class="dim"></p>
    <button data-act="reset" class="danger">${resetArm ? 'Tap again to erase all progress' : 'Reset progress'}</button>
    <button class="pri" data-act="back">Back</button>`,
  pause: () => `
    <h2>Paused</h2>
    <p class="sub">${esc(regLabel(G.n))} · ${Math.round(prog() * 100)}%</p>
    <button class="pri" data-act="resume">Resume</button>
    <button data-act="retry">Restart region</button>
    <button data-act="sound">Sound</button>
    <button data-act="menu">Quit to menu</button>`,
  sound: () => `
    <h2>Sound</h2>
    <label class="vol">Music <input type="range" id="volMusic" min="0" max="1" step="0.05" value="${AudioCfg.music}"></label>
    <label class="vol">Effects <input type="range" id="volSfx" min="0" max="1" step="0.05" value="${AudioCfg.sfx}"></label>
    ${navigator.vibrate ? `<button data-act="haptics">Vibration: ${AudioCfg.haptics ? 'On' : 'Off'}</button>` : ''}
    <p class="hint">Sound starts after your first tap. On iPhone, if you hear nothing, check the silent switch and the volume buttons.</p>
    <button class="pri" data-act="back">Done</button>`,
  dead: () => `
    <h2 class="bad">DEFEATED</h2>
    <p class="sub">${esc(regLabel(G.n))} · ${G.phase === 'boss' ? 'at the boss' : G.phase === 'mini' ? 'at the mini-boss' : G.phase === 'swarm' ? 'overrun by the horde' : Math.round(prog() * 100) + '% through'}</p>
    <table class="kv">
      <tr><td>Coins this run</td><td>● ${fmt(G.runCoins)}</td></tr>
      <tr><td>Kills</td><td>${G.runKills}</td></tr>
      <tr><td>Run time</td><td>${hm(G.t)}</td></tr>
      <tr><td>Regions cleared</td><td>${G.n - G.startN}</td></tr>
    </table>
    <div class="coins">● ${fmt(S.coins)}</div>
    <button class="pri" data-act="retry">Retry ${esc(regLabel(G.n))}</button>
    <button data-act="shop">Upgrades</button>
    <button data-act="menu">Menu</button>`
};
function showMenu(name) {
  menu = name;
  ui$.hidden = !name; pauseBtn.hidden = !!name;
  if (!name) return;
  if (name !== 'stats') resetArm = false;
  ui$.innerHTML = '<div class="card">' + MENUS[name]() + '</div>';
  if (name === 'stats') $('saveCode').value = btoa(unescape(encodeURIComponent(JSON.stringify(S))));
}
function startRun(n) { newRun(n); showMenu(null); }
ui$.addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act !== 'buy') sfx('ui');
  switch (act) {
    case 'continue': startRun(S.maxRegion); break;
    case 'regions': showMenu('regions'); break;
    case 'start': startRun(+b.dataset.n); break;
    case 'shop': shopFrom = menu; showMenu('shop'); break;
    case 'stats': showMenu('stats'); break;
    case 'back': showMenu(menu === 'shop' ? shopFrom : menu === 'sound' ? soundFrom : 'main'); break;
    case 'buy': if (buy(UPG[b.dataset.k])) { sfx('buy'); saveGame(); showMenu('shop'); } else sfx('deny'); break;
    case 'sound': soundFrom = menu; showMenu('sound'); break;
    case 'haptics': AudioCfg.haptics = !AudioCfg.haptics; saveAudioCfg(); if (AudioCfg.haptics) navigator.vibrate(30); showMenu('sound'); break;
    case 'resume': showMenu(null); break;
    case 'retry': startRun(G.n); break;
    case 'menu': saveGame(); showMenu('main'); break;
    case 'copySave': copyText($('saveCode'), $('saveMsg')); break;
    case 'loadSave':
      try { const s = JSON.parse(decodeURIComponent(escape(atob($('saveCode').value.trim())))); if (!s || s.v !== 2) throw 0; S = Object.assign(freshSave(), s); saveGame(); newRun(S.maxRegion); showMenu('main'); }
      catch (err) { $('saveMsg').textContent = 'That save code is not valid.'; }
      break;
    case 'reset':
      if (!resetArm) { resetArm = true; showMenu('stats'); }
      else { resetArm = false; S = freshSave(); saveGame(); newRun(0); showMenu('main'); }
      break;
  }
});
ui$.addEventListener('input', e => {
  const id = e.target.id;
  if (id === 'volMusic') { AudioCfg.music = +e.target.value; saveAudioCfg(); }
  else if (id === 'volSfx') { AudioCfg.sfx = +e.target.value; saveAudioCfg(); sfx('coin'); }
});
pauseBtn.addEventListener('click', () => { if (G.state === 'play' && !menu) showMenu('pause'); });
hooks.onDeath = () => { if (!Sim.on) setTimeout(() => { if (G.state === 'dead') showMenu('dead'); }, 1000); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { saveGame(); if (G && G.state === 'play' && !menu) showMenu('pause'); } });
async function copyText(ta, msg) {
  try { await navigator.clipboard.writeText(ta.value); msg.textContent = 'Copied.'; }
  catch (e) { ta.focus(); ta.select(); msg.textContent = 'Selected — press Ctrl+C (or long-press → Copy).'; }
}

// ---------- canvas sizing ----------
const screen$ = $('screen');
function fit() {
  const st = $('stage'), aw = st.clientWidth - 8, ah = st.clientHeight - 8;
  H = clamp(Math.round(W * ah / aw), 900, 1170);
  CAMH = (H - 140 - HORIZON) * CAM_BACK / F;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  view = Math.max(0.2, Math.min(aw / W, ah / H));
  const cw = Math.round(W * view), ch = Math.round(H * view);
  screen$.style.width = cw + 'px'; screen$.style.height = ch + 'px';
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
}
new ResizeObserver(fit).observe($('stage'));

// ---------- input ----------
let drag = null;
const toLocalX = e => { const r = cv.getBoundingClientRect(); return (e.clientX - r.left) / r.width * W; };
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); drag = { x: toLocalX(e) }; });
cv.addEventListener('pointermove', e => {
  if (!G || G.state !== 'play' || menu) return;
  const lx = toLocalX(e);
  if (C.mouseFollow && e.pointerType === 'mouse') { G.tx = clamp((lx - W / 2) / PPU * C.steerSensitivity, -ROAD + 0.35, ROAD - 0.35); return; }
  if (!drag) return;
  G.tx = clamp(G.tx + (lx - drag.x) / PPU * C.steerSensitivity, -ROAD + 0.35, ROAD - 0.35); drag.x = lx;
});
const endDrag = () => { drag = null; };
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
function setOpt(k, v) { C[k] = v; saveConfig(); syncPanel(); }
addEventListener('keydown', e => {
  const t = e.target; if (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox')) return;
  if (t.tagName === 'INPUT') t.blur();
  switch (e.code) {
    case 'ArrowLeft': case 'KeyA': keys.left = true; e.preventDefault(); break;
    case 'ArrowRight': case 'KeyD': keys.right = true; e.preventDefault(); break;
    case 'KeyP': case 'Escape': if (menu === 'pause') showMenu(null); else if (!menu && G.state === 'play') showMenu('pause'); break;
    case 'Space': e.preventDefault(); if (menu === 'main') startRun(S.maxRegion); else if (menu === 'dead') startRun(G.n); else if (menu === 'pause') showMenu(null); else if (!menu) showMenu('pause'); break;
    case 'KeyR': if (G) startRun(G.n); break;
    case 'KeyB': skipTo('boss'); break;
    case 'KeyM': skipTo('mini'); break;
    case 'KeyJ': skipTo('swarm'); break;
    case 'KeyH': setOpt('showHitboxes', !C.showHitboxes); break;
    case 'KeyG': setOpt('godMode', !C.godMode); break;
    case 'Tab': e.preventDefault(); document.body.classList.toggle('nopanel'); break;
    default: if (/^Digit[1-8]$/.test(e.code) && G) G.weapon = +e.code.slice(5) - 1;
  }
});
addEventListener('keyup', e => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false; if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false; });
addEventListener('blur', () => { keys.left = keys.right = false; });

// ---------- tuning panel ----------
$('groups').innerHTML = SCHEMA.map(([name, rows], gi) => '<details' + (gi < 1 ? ' open' : '') + '><summary>' + name + '</summary>' + rows.map(([k, lab, mn, mx, st, r]) =>
  st === 'b'
    ? '<div class="row chk"><input type="checkbox" id="o_' + k + '"><label for="o_' + k + '"' + (r ? ' class="r"' : '') + '>' + lab + '</label></div>'
    : '<div class="row"><label for="o_' + k + '"' + (r ? ' class="r"' : '') + '>' + lab + '</label><output id="v_' + k + '"></output><input type="range" id="o_' + k + '" min="' + mn + '" max="' + mx + '" step="' + st + '"></div>'
).join('') + '</details>').join('');
function syncPanel() {
  for (const [, rows] of SCHEMA) for (const [k, , , , st] of rows) {
    const el = $('o_' + k); if (st === 'b') el.checked = !!C[k]; else { el.value = C[k]; $('v_' + k).textContent = +(+C[k]).toFixed(3); }
  }
}
for (const [, rows] of SCHEMA) for (const [k, , , , st, r] of rows) {
  const el = $('o_' + k);
  el.addEventListener(st === 'b' ? 'change' : 'input', () => {
    C[k] = st === 'b' ? el.checked : parseFloat(el.value);
    if (st !== 'b') $('v_' + k).textContent = +C[k].toFixed(3);
    if (r) $('restartNote').classList.add('on');
    saveConfig();
  });
  el.addEventListener('change', () => el.blur());
}
syncPanel();
$('jumpRegion').innerHTML = REGIONS.map((R, i) => `<option value="${i}">${i + 1}. ${esc(R.name)}</option>`).join('') + REGIONS.map((R, i) => `<option value="${i + NREG}">${i + 1}. ${esc(R.name)} (Loop 2)</option>`).join('');
$('simTarget').innerHTML = REGIONS.map((R, i) => `<option value="${i + 1}" ${i === NREG - 1 ? 'selected' : ''}>Clear region ${i + 1} (${esc(R.name)})</option>`).join('');
const showJson = () => { $('json').value = JSON.stringify(C, null, 2); };
$('bRestart').onclick = () => { $('restartNote').classList.remove('on'); startRun(G.n); };
$('bMini').onclick = () => skipTo('mini');
$('bSwarm').onclick = () => skipTo('swarm');
$('bBoss').onclick = () => skipTo('boss');
$('bJump').onclick = () => startRun(+$('jumpRegion').value);
$('bCoins').onclick = () => { S.coins += Math.round(25000 * C.coinGrowth ** S.maxRegion); saveGame(); if (menu === 'shop') showMenu('shop'); };
$('bUnlock').onclick = () => { S.maxRegion++; saveGame(); if (menu === 'main') showMenu('main'); };
$('togglePanel').onclick = () => document.body.classList.toggle('nopanel');
$('bRefresh').onclick = showJson;
$('bCopy').onclick = () => { showJson(); copyText($('json'), $('jsonMsg')); };
$('bApply').onclick = () => {
  try { const o = JSON.parse($('json').value); if (!o || typeof o !== 'object') throw new Error('not an object'); C = Object.assign(clone(DEFAULTS), o); saveConfig(); syncPanel(); $('jsonMsg').textContent = 'Applied.'; }
  catch (e) { $('jsonMsg').textContent = 'Invalid JSON: ' + e.message; }
};
$('bReset').onclick = () => { C = clone(DEFAULTS); saveConfig(); syncPanel(); showJson(); $('jsonMsg').textContent = 'Defaults restored.'; };
showJson();
$('bSim').onclick = () => {
  if (Sim.on) { simEnd(); renderSim(); return; }
  showMenu(null); pauseBtn.hidden = true;
  simStart(+$('simTarget').value, +$('simHours').value || 40);
  $('bSim').textContent = 'Stop sim';
};
function renderSim() {
  const d = Sim.d; if (!d) return;
  $('bSim').textContent = Sim.on ? 'Stop sim' : 'Run balance sim';
  const rows = Object.keys(d.reach).map(Number).filter(n => n > 0).map(n => `<tr><td>${n}</td><td>${esc(regionOf(n - 1).name)}</td><td>${hm(d.reach[n] - (d.reach[n - 1] || 0))}</td><td>${hm(d.reach[n])}</td><td>${d.deaths[n - 1] || 0}</td></tr>`).join('');
  $('simOut').innerHTML = `<p class="sub">${Sim.on ? 'Running… ' : 'Done. '}${hm(Sim.on ? S.stats.time : d.time)} simulated play, ${d.runs} runs.</p>
    <table><thead><tr><th>#</th><th>Cleared</th><th>Took</th><th>Total</th><th>Deaths</th></tr></thead><tbody>${rows || '<tr><td colspan="5">—</td></tr>'}</tbody></table>
    ${d.swarm && d.swarm.total ? '<p class="sub">Horde clear rate: ' + Math.round(d.swarm.rate * 100) + '% (' + d.swarm.won + ' / ' + d.swarm.total + ' attempts)</p>' : ''}
    ${d.up ? '<p class="dim">Upgrades bought: ' + esc(Object.entries(d.up).map(([k, v]) => k + ' ' + v).join(', ')) + '</p>' : ''}`;
}

// ---------- main loop ----------
let last = performance.now(), fps = 60, saveT = 0, simDraw = 0;
function frame(now) {
  const raw = Math.min(0.05, (now - last) / 1000); last = now;
  fps += ((raw > 0 ? 1 / raw : 60) - fps) * 0.05;
  if (Sim.on) {
    const done = simChunk(30);
    if (done || (simDraw += raw) > 0.5) { simDraw = 0; renderSim(); }
    if (done) showMenu('main');
    ctx.setTransform(view * dpr, 0, 0, view * dpr, 0, 0); ctx.fillStyle = '#12141a'; ctx.fillRect(0, 0, W, H);
    audioTick();
    if (Sim.on) { label('BALANCE SIM', W / 2, 380, 36, '#ffcf3a'); label(hm(S.stats.time) + ' simulated', W / 2, 430, 20, '#fff'); label(regLabel(S.maxRegion), W / 2, 465, 16, '#cfe'); }
    requestAnimationFrame(frame); return;
  }
  if (G.state === 'play' && !menu) {
    if (C.bot) botSteer();
    update(raw * C.timeScale);
    S.stats.time += raw;
    if ((saveT += raw) > 5) { saveT = 0; saveGame(); }
  } else if (G.state === 'dead') {
    for (const p of G.parts) { p.x += p.vx * raw; p.z += p.vz * raw; p.y = Math.max(0, p.y + p.vy * raw); p.vy -= 14 * raw; p.life -= raw; }
    G.parts = G.parts.filter(p => p.life > 0); G.shake = Math.max(0, G.shake - raw * 2.5); G.flash = Math.max(0, G.flash - raw);
  }
  render();
  audioTick();
  if (G.state === 'dead') { ctx.fillStyle = 'rgba(10,0,0,.35)'; ctx.fillRect(0, 0, W, H); }
  requestAnimationFrame(frame);
}

// console hooks for debugging: __gr.G, __gr.S, __gr.sim(target, hours, ms)
window.__gr = { get G() { return G; }, get S() { return S; }, get C() { return C; }, update, render, newRun, simStart, simChunk, get sim() { return Sim; } };

// canvas text only picks up a web font once it has loaded
try { document.fonts.load('20px "Permanent Marker"'); document.fonts.load('20px "Black Ops One"'); } catch (e) {}
if (innerWidth < 900) document.body.classList.add('nopanel');
newRun(S.maxRegion); S.stats.runs--;
fit();
showMenu('main');
requestAnimationFrame(frame);
