// ============================================================
//  AUDIO — every sound is synthesized with Web Audio at runtime: no sound files to download or
//  cache, so it is tiny and works offline. SOUNDS (js/art.js) can replace any effect with a file.
//  The engine calls sfx(name, arg) at game events; music follows the game state via audioTick()
//  (called every frame from ui.js). Nothing plays before the first tap or key press (browsers and
//  iOS require a gesture), and nothing plays while the balance sim runs.
// ============================================================
const AUD_KEY = 'gunrunner.audio.v1';
const AudioCfg = (() => { const d = { music: 0.6, sfx: 0.8, haptics: true }; try { Object.assign(d, JSON.parse(localStorage.getItem(AUD_KEY)) || {}); } catch (e) {} return d; })();
function saveAudioCfg() { try { localStorage.setItem(AUD_KEY, JSON.stringify(AudioCfg)); } catch (e) {} audioVolumes(); }

let AC = null, sfxBus = null, musBus = null, musDuck = null, noiseBuf = null, driveCurve = null;
const panBus = [], SND_BUF = {};
const mtof = m => 440 * 2 ** ((m - 69) / 12);
const simOn = () => typeof Sim !== 'undefined' && Sim.on;

function audioInit() {
  if (AC) { if (AC.state !== 'running' && !document.hidden) AC.resume().catch(() => {}); return; }
  const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}   // iOS: keep playing with the silent switch on
  AC = new Ctx();
  const comp = AC.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
  comp.connect(AC.destination);
  sfxBus = AC.createGain(); sfxBus.connect(comp);
  musDuck = AC.createGain(); musDuck.connect(comp);
  musBus = AC.createGain(); musBus.connect(musDuck);
  // a few fixed stereo positions instead of one panner per sound
  for (const p of [-0.55, -0.25, 0, 0.25, 0.55]) {
    if (AC.createStereoPanner) { const n = AC.createStereoPanner(); n.pan.value = p; n.connect(sfxBus); panBus.push(n); } else panBus.push(sfxBus);
  }
  noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  driveCurve = new Float32Array(256); for (let i = 0; i < 256; i++) driveCurve[i] = Math.tanh((i / 128 - 1) * 3);
  audioVolumes();
  const s = AC.createBufferSource(); s.buffer = AC.createBuffer(1, 1, 22050); s.connect(AC.destination); s.start(0);   // iOS unlock
  for (const k in SOUNDS) fetch(SOUNDS[k]).then(r => r.arrayBuffer()).then(b => AC.decodeAudioData(b)).then(buf => { SND_BUF[k] = buf; }).catch(() => {});
}
for (const ev of ['pointerdown', 'touchend', 'keydown']) addEventListener(ev, audioInit, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!AC) return; if (document.hidden) AC.suspend().catch(() => {}); else AC.resume().catch(() => {}); });
function audioVolumes() { if (!AC) return; sfxBus.gain.value = AudioCfg.sfx ** 2 * 0.9; musBus.gain.value = AudioCfg.music ** 2 * 0.36; }

// ---------- synth building blocks (dest = output node, t = start time in AC seconds) ----------
function tone(dest, type, f0, f1, t, dur, vol, a) {
  const o = AC.createOscillator(), g = AC.createGain(); a = a || 0.003;
  o.type = type; o.frequency.value = f0; o.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.01));
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
function hiss(dest, t, dur, vol, type, f0, f1, q, a) {
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); a = a || 0.002;
  // set .value too: a filter that jumps from the 350 Hz default as the noise starts can click
  s.buffer = noiseBuf; f.type = type || 'bandpass'; f.Q.value = q || 1; f.frequency.value = f0; f.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.01));
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
}
// oscillator → optional drive → lowpass sweep → gate-like envelope (bass, arps, leads, pads)
function synth(dest, type, f, t, dur, vol, cut0, cut1, q, drive, a) {
  const o = AC.createOscillator(), fl = AC.createBiquadFilter(), g = AC.createGain(); a = a || 0.005;
  o.type = type; o.frequency.value = f;
  fl.type = 'lowpass'; fl.Q.value = q || 1; fl.frequency.value = cut0; fl.frequency.setValueAtTime(cut0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(60, cut1), t + dur);
  g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + Math.max(a, dur * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let n = o; if (drive) { const ws = AC.createWaveShaper(); ws.curve = driveCurve; o.connect(ws); n = ws; }
  n.connect(fl); fl.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
const rr = (a, b) => a + Math.random() * (b - a);
const arp = (o, t, freqs, gap, dur, vol, type) => freqs.forEach((f, i) => tone(o, type || 'square', f, 0, t + i * gap, dur, vol));

// ---------- sound effects ----------
const COIN_STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
let coinN = 0, coinT = 0;
const SFX = {
  shot(t, o, w) {
    const r = rr(0.96, 1.04);
    switch (w | 0) {
      case 0: tone(o, 'square', 880 * r, 260, t, 0.06, 0.06); hiss(o, t, 0.03, 0.05, 'highpass', 2500); break;                       // pistol
      case 1: tone(o, 'square', 1150 * r, 420, t, 0.045, 0.05); hiss(o, t, 0.025, 0.045, 'highpass', 3200); break;                   // SMG
      case 2: hiss(o, t, 0.2, 0.28, 'lowpass', 3200 * r, 300, 0.7); tone(o, 'sine', 150, 50, t, 0.14, 0.26); break;                  // shotgun
      case 3: tone(o, 'sawtooth', 760 * r, 110, t, 0.12, 0.07); hiss(o, t, 0.08, 0.15, 'bandpass', 1600, 500, 1.2); tone(o, 'sine', 100, 45, t, 0.1, 0.18); break; // rifle
      case 4: tone(o, 'square', 1500 * r, 650, t, 0.03, 0.04); hiss(o, t, 0.022, 0.045, 'highpass', 3500); break;                    // minigun
      case 5: tone(o, 'sine', 1500 * r, 260, t, 0.13, 0.1); tone(o, 'triangle', 750 * r, 140, t, 0.13, 0.06); break;                 // plasma
      case 6: tone(o, 'sawtooth', 2600 * r, 70, t, 0.4, 0.07); tone(o, 'sine', 70, 35, t, 0.3, 0.28); hiss(o, t, 0.35, 0.1, 'highpass', 6000, 900, 0.8); break; // railgun
      default: tone(o, 'sine', 2300 * r, 950, t, 0.06, 0.055); tone(o, 'square', 1150 * r, 480, t, 0.05, 0.022);                      // laser
    }
  },
  hit(t, o) { hiss(o, t, 0.035, 0.05, 'bandpass', rr(2200, 3000), 1700, 2); },
  bhit(t, o) { tone(o, 'square', 190, 120, t, 0.05, 0.04); hiss(o, t, 0.04, 0.06, 'bandpass', 1300, 800, 3); },
  kill(t, o, a) {
    const sw = a && a.swarm, el = a && a.elite, r = rr(0.85, 1.15);
    hiss(o, t, sw ? 0.08 : 0.15, sw ? 0.1 : el ? 0.3 : 0.2, 'bandpass', 1100 * r, 260, 1.3);
    tone(o, 'sine', 240 * r, 60, t, sw ? 0.07 : 0.12, sw ? 0.09 : 0.18);
    if (el) tone(o, 'sine', 90, 35, t, 0.3, 0.32);
  },
  coin(t, o) {
    coinN = t - coinT > 0.45 ? 0 : Math.min(coinN + 1, COIN_STEPS.length - 1); coinT = t;
    const k = 2 ** (COIN_STEPS[coinN] / 12);
    tone(o, 'triangle', 1318 * k, 0, t, 0.06, 0.06); tone(o, 'square', 1976 * k, 0, t + 0.04, 0.09, 0.025);
  },
  gatehit(t, o) { tone(o, 'triangle', rr(1150, 1350), 0, t, 0.04, 0.03); },
  gate(t, o, good) {
    if (good) { arp(o, t, [523, 659, 784, 1047], 0.055, 0.1, 0.055); tone(o, 'triangle', 1047, 0, t + 0.22, 0.25, 0.06); }
    else { tone(o, 'sawtooth', 320, 110, t, 0.32, 0.08); tone(o, 'square', 160, 80, t, 0.28, 0.05); }
  },
  barrel(t, o) { hiss(o, t, 0.12, 0.3, 'bandpass', 750, 400, 2.5); hiss(o, t + 0.01, 0.22, 0.17, 'lowpass', 500, 120, 0.8); tone(o, 'sine', 130, 50, t, 0.14, 0.24); },
  gun(t, o) {
    for (const d of [0, 0.1]) { hiss(o, t + d, 0.03, 0.2, 'highpass', 3000); tone(o, 'square', 2400, 1200, t + d, 0.02, 0.04); }
    arp(o, t + 0.16, [392, 523, 784], 0.06, 0.12, 0.05);
  },
  dual(t, o) { SFX.gun(t, o); arp(o, t + 0.36, [1047, 1319, 1568, 2093], 0.05, 0.15, 0.045, 'sine'); },
  heal(t, o) { tone(o, 'sine', 523, 1047, t, 0.35, 0.09); tone(o, 'triangle', 784, 1568, t + 0.08, 0.35, 0.05); },
  shieldUp(t, o) { arp(o, t, [880, 1109, 1319, 1760], 0.04, 0.3, 0.045, 'sine'); hiss(o, t, 0.3, 0.035, 'highpass', 6000); },
  shieldBreak(t, o) { hiss(o, t, 0.3, 0.2, 'highpass', 5000, 1500, 0.7); tone(o, 'sine', 1400, 300, t, 0.25, 0.08); },
  dodge(t, o) { hiss(o, t, 0.2, 0.13, 'bandpass', 1800, 350, 1.5); },
  hurt(t, o) { tone(o, 'square', 240, 70, t, 0.22, 0.1); hiss(o, t, 0.16, 0.26, 'lowpass', 900, 150); tone(o, 'sine', 95, 40, t, 0.22, 0.32); },
  die(t, o) { tone(o, 'sawtooth', 440, 55, t, 1.1, 0.11); tone(o, 'square', 220, 40, t + 0.05, 1, 0.05); hiss(o, t, 0.9, 0.24, 'lowpass', 700, 80); },
  boom(t, o, s) {   // s: size, or { x, s }
    s = clamp((s && s.s) || s || 1, 0.4, 2.2);
    hiss(o, t, 0.45 * s + 0.15, 0.36 * Math.min(1.4, s), 'lowpass', 1400, 70, 0.8);
    tone(o, 'sine', 120, 32, t, 0.4 * s + 0.1, 0.42 * Math.min(1.3, s));
  },
  eshot(t, o) { tone(o, 'triangle', 640 * rr(0.9, 1.1), 230, t, 0.1, 0.045); },
  slam(t, o) { tone(o, 'sine', 85, 28, t, 0.45, 0.5); hiss(o, t, 0.35, 0.32, 'lowpass', 380, 60); },
  warn(t, o) { tone(o, 'square', 1600, 0, t, 0.05, 0.03); tone(o, 'square', 1600, 0, t + 0.12, 0.05, 0.03); },
  laserWarn(t, o) { tone(o, 'sine', 300, 1300, t, 0.85, 0.055); },
  beam(t, o) { tone(o, 'sawtooth', 110, 100, t, 0.8, 0.08); tone(o, 'square', 113, 0, t, 0.8, 0.045); hiss(o, t, 0.8, 0.07, 'bandpass', 2400, 2000, 4); },
  summon(t, o) { tone(o, 'triangle', 200, 600, t, 0.4, 0.06); tone(o, 'triangle', 300, 900, t + 0.05, 0.4, 0.045); },
  bshield(t, o) { tone(o, 'sine', 300, 900, t, 0.3, 0.07); hiss(o, t, 0.3, 0.045, 'highpass', 4000); },
  roar(t, o, k) {
    k = k || 1;
    tone(o, 'sawtooth', 150, 70, t, 0.7 * k, 0.1); tone(o, 'sawtooth', 154, 72, t, 0.7 * k, 0.08);
    hiss(o, t, 0.8 * k, 0.28, 'bandpass', 700, 180, 2, 0.05);
  },
  enraged(t, o) { SFX.roar(t, o, 1.5); SFX.boom(t, o, 0.8); },
  bossIntro(t, o, mini) {
    const r = mini ? 98 : 73, d = mini ? 0.9 : 1.5;
    for (const f of [r, r * 1.5, r * 2]) synth(o, 'sawtooth', f, t, d, 0.06, 400, 2400, 2, false, 0.08);
    SFX.boom(t, o, 1.2);
    if (!mini) SFX.roar(t + 0.35, o, 1.3);
  },
  bossDown(t, o, mini) {
    SFX.boom(t, o, 2);
    const s = t + 0.45, notes = mini ? [523, 659, 784] : [523, 659, 784, 1047];
    arp(o, s, notes, 0.1, 0.12, 0.06);
    const c = s + notes.length * 0.1;
    for (const f of mini ? [784] : [523, 659, 784]) tone(o, 'triangle', f, 0, c, mini ? 0.3 : 0.7, 0.06, 0.01);
  },
  hordeIn(t, o) { for (let i = 0; i < 4; i++) tone(o, 'square', i % 2 ? 880 : 620, 0, t + i * 0.28, 0.26, 0.045); tone(o, 'sawtooth', 55, 0, t, 1.1, 0.06); },
  hordeClear(t, o) { arp(o, t, [659, 784, 988, 1319], 0.08, 0.12, 0.06); tone(o, 'triangle', 1319, 0, t + 0.32, 0.4, 0.06); },
  breach(t, o) { tone(o, 'sine', 110, 40, t, 0.15, 0.28); hiss(o, t, 0.12, 0.18, 'bandpass', 500, 200, 1.5); },
  gust(t, o) { hiss(o, t, 1.6, 0.11, 'bandpass', 450, 1300, 1.2, 0.5); },
  ui(t, o) { tone(o, 'triangle', 1100, 900, t, 0.04, 0.05); },
  buy(t, o) { tone(o, 'triangle', 1568, 0, t, 0.08, 0.07); tone(o, 'triangle', 2093, 0, t + 0.07, 0.18, 0.07); hiss(o, t, 0.05, 0.05, 'highpass', 5000); },
  deny(t, o) { tone(o, 'square', 200, 150, t, 0.15, 0.05); }
};
// minimum seconds between two plays of the same sound (fast weapons and hordes would stack up)
const SFX_MIN = { shot: 0.055, hit: 0.03, bhit: 0.05, kill: 0.025, coin: 0.035, eshot: 0.06, boom: 0.06, breach: 0.04, gatehit: 0.07, warn: 0.15 };
const HAPTIC = { hurt: 45, breach: 20, die: [80, 60, 160], dual: 25, gun: 20, bossDown: [40, 40, 90], shieldBreak: 30 };
const lastSfx = {};
function sfx(name, a) {
  if (!AC || simOn()) return;
  if (AudioCfg.haptics && navigator.vibrate && (HAPTIC[name] || (name === 'boom' && ((a && a.s) || a) >= 1.2))) { try { navigator.vibrate(HAPTIC[name] || 30); } catch (e) {} }
  if (AC.state !== 'running' || AudioCfg.sfx <= 0) return;
  const t = AC.currentTime;
  if (t - (lastSfx[name] || -9) < (SFX_MIN[name] || 0.02)) return;
  lastSfx[name] = t;
  const x = a && typeof a === 'object' && a.x !== undefined ? a.x : 0, out = panBus[clamp(Math.round(x / ROAD * 2) + 2, 0, 4)];
  try {   // sound must never break the simulation that called it
    if (SND_BUF[name]) { const s = AC.createBufferSource(); s.buffer = SND_BUF[name]; s.connect(out); s.start(t); return; }
    if (SFX[name]) SFX[name](t + 0.005, out, a);
  } catch (e) { if (!sfx.warned) { sfx.warned = true; console.warn('sfx', name, e); } }
}

// ---------- music: a small step sequencer, one song per region ----------
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11], mixo: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11]
};
const KITS = {   // 16 steps per bar: k kick, s snare, h hat, b bass
  four:    { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', b: '..x...x...x...x.' },
  punk:    { k: 'x.x...x.x.x...x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', b: 'x.x.x.x.x.x.x.x.' },
  shuffle: { k: 'x.....x...x.....', s: '....x.......x..x', h: 'x..x..x.x..x..x.', b: 'x..x..x.x..x..x.' },
  half:    { k: 'x.........x.....', s: '........x.......', h: 'x.x.x.x.x.x.x.x.', b: 'x.......x...x...' },
  swamp:   { k: 'x......x..x.....', s: '....x.......x...', h: '..x...x...x...x.', b: 'x......x..x.....' },
  none:    { k: '', s: '', h: '', b: 'x.......x.......' }
};
// root = MIDI note of the bass, prog = scale degree of each bar's chord, lead = melody waveform
const SONGS = [
  { root: 43, scale: 'major', bpm: 124, prog: [0, 4, 5, 3], kit: 'four', lead: 'square' },       // Green Valley
  { root: 40, scale: 'phrygian', bpm: 112, prog: [0, 1, 0, 6], kit: 'shuffle', lead: 'sawtooth' }, // Dust Canyon
  { root: 45, scale: 'minor', bpm: 118, prog: [0, 5, 2, 6], kit: 'half', lead: 'triangle' },     // Frozen Pass
  { root: 38, scale: 'dorian', bpm: 104, prog: [0, 3, 0, 4], kit: 'swamp', lead: 'square' },     // Toxic Swamp
  { root: 36, scale: 'harmonic', bpm: 138, prog: [0, 5, 4, 4], kit: 'punk', lead: 'sawtooth' },  // Volcano
  { root: 41, scale: 'minor', bpm: 128, prog: [0, 5, 2, 6], kit: 'four', lead: 'sawtooth' },     // Neon City
  { root: 39, scale: 'harmonic', bpm: 100, prog: [0, 5, 3, 4], kit: 'half', lead: 'triangle' },  // Haunted Woods
  { root: 44, scale: 'lydian', bpm: 116, prog: [0, 1, 0, 4], kit: 'half', lead: 'triangle' },    // Crystal Caverns
  { root: 42, scale: 'dorian', bpm: 132, prog: [0, 6, 5, 6], kit: 'punk', lead: 'square' },      // Storm Coast
  { root: 40, scale: 'minor', bpm: 140, prog: [0, 0, 5, 6], kit: 'punk', lead: 'sawtooth' },     // Scrapyard Wastes
  { root: 43, scale: 'mixo', bpm: 130, prog: [0, 6, 3, 0], kit: 'four', lead: 'square' },        // Sky Fortress
  { root: 37, scale: 'phrygian', bpm: 120, prog: [0, 1, 5, 1], kit: 'half', lead: 'sawtooth' }   // The Void
];
const MENU_SONG = { root: 45, scale: 'dorian', bpm: 92, prog: [0, 5, 3, 4], kit: 'none', lead: 'triangle' };
// each song gets a fixed two-bar melody (8th notes, scale degrees above the bar's chord; null = rest)
function seeded(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x ^= x + Math.imul(x ^ x >>> 7, 61 | x); return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
[...SONGS, MENU_SONG].forEach((s, i) => {
  const r = seeded(i * 7919 + 17), pool = [0, 2, 4, 4, 7, 1, 3, 5, 6, 0];
  s.motif = Array.from({ length: 32 }, (_, k) => k % 2 || r() < 0.3 ? null : pool[r() * pool.length | 0]);
});
function songNote(s, deg, chord, oct) {
  const sc = SCALES[s.scale], d = chord + deg, o = Math.floor(d / 7);
  return s.root + 12 * (oct + o) + sc[((d % 7) + 7) % 7];
}
// level: -1 off, 0 menu (pads), 1 running, 2 horde / mini-boss, 3 boss (faster, driven bass)
const Music = { song: null, level: -1, step: 0, next: 0, pend: null };
function kick(t) { tone(musBus, 'sine', 150, 45, t, 0.28, 0.5); }
function snare(t) { hiss(musBus, t, 0.16, 0.2, 'bandpass', 1900, 1200, 0.9); tone(musBus, 'triangle', 200, 140, t, 0.09, 0.1); }
function hat(t, v) { hiss(musBus, t, 0.035, v, 'highpass', 7500); }
function musicStep(t, spb) {
  const M = Music, s = M.song, lv = M.level, i = M.step % 16, bar = Math.floor(M.step / 16), cd = s.prog[bar % s.prog.length];
  const kit = KITS[lv === 0 ? 'none' : s.kit], o = musBus;
  if (kit.k[i] === 'x') kick(t);
  if (kit.s[i] === 'x') snare(t);
  if ((lv >= 2 ? 'x'.repeat(16) : kit.h)[i] === 'x') hat(t, lv >= 2 && i % 2 ? 0.035 : 0.07);
  if (lv >= 3 && i === 0 && bar % 4 === 0) hiss(o, t, 1.2, 0.1, 'highpass', 5000, 3000, 0.5);
  const bp = lv >= 3 ? 'x.xxx.xxx.xxx.xx' : kit.b;
  if (bp[i] === 'x') synth(o, 'sawtooth', mtof(songNote(s, 0, cd, 0) + (lv >= 3 && i % 4 === 2 ? 12 : 0)), t, spb * (lv >= 3 ? 0.9 : 1.8), 0.15, lv >= 3 ? 1500 : 900, 180, 3, lv >= 3);
  if (lv === 0) {
    if (i === 0) for (const d of [0, 2, 4]) synth(o, 'triangle', mtof(songNote(s, d, cd, 1)), t, spb * 15.5, 0.04, 1800, 700, 0.7, false, 0.4);
    if (i % 4 === 2) synth(o, 'sine', mtof(songNote(s, [0, 2, 4, 7][(M.step >> 2) % 4], cd, 2)), t, spb * 3, 0.03, 2500, 1200);
    return;
  }
  if (lv >= 2 || i % 2 === 0) synth(o, s.lead === 'triangle' ? 'triangle' : 'square', mtof(songNote(s, [0, 2, 4, 7][(M.step >> (lv >= 2 ? 0 : 1)) % 4], cd, 2)), t, spb * 0.9, lv >= 2 ? 0.04 : 0.026, 3000, 900);
  // the melody comes in for hordes and bosses, and for two bars out of every eight while running
  const m = s.motif[M.step % 32];
  if (m !== null && (lv >= 2 || bar % 8 >= 6)) synth(o, s.lead, mtof(songNote(s, m, cd, 2)), t, spb * 1.9, 0.05, 2600, 1100, 2);
}
setInterval(() => {
  const M = Music;
  if (!AC || AC.state !== 'running' || M.level < 0) return;
  while (M.next < AC.currentTime + 0.12) {
    if (M.next < AC.currentTime - 0.25) M.next = AC.currentTime + 0.03;   // fell behind (tab was throttled): skip ahead
    if (M.pend && (M.step % 16 === 0 || (M.pend.song === M.song && M.step % 4 === 0))) { M.song = M.pend.song; M.level = M.pend.level; M.pend = null; }
    if (M.level < 0) return;
    const spb = 60 / (M.song.bpm * (M.level >= 3 ? 1.06 : 1)) / 4;
    musicStep(M.next, spb);
    M.next += spb; M.step++;
  }
}, 25);
function musicSet(song, level) {
  const M = Music;
  if (level < 0) { M.level = -1; M.pend = null; return; }
  if (M.level < 0) { M.song = song; M.level = level; M.step = 0; M.next = AC.currentTime + 0.06; M.pend = null; return; }
  if (song !== M.song || level !== M.level) M.pend = { song, level }; else M.pend = null;
}

// called every frame by ui.js: picks the song and intensity, ducks music while paused, plays boss stingers
let audPhase = null, audDuck = 1;
function audioTick() {
  if (!AC) return;
  let song = MENU_SONG, level = -1;
  if (!simOn() && G && AudioCfg.music > 0) {
    if (G.state === 'play' && (!menu || menu === 'pause')) { song = SONGS[G.n % SONGS.length]; level = G.phase === 'boss' ? 3 : G.phase === 'run' ? 1 : 2; }
    else if (G.state !== 'dead' || menu) level = 0;   // silent for the death sting, then the menu theme
  }
  musicSet(song, level);
  const duck = menu === 'pause' ? 0.35 : 1;
  if (duck !== audDuck) { audDuck = duck; musDuck.gain.setTargetAtTime(duck, AC.currentTime, 0.08); }
  const ph = G && G.state === 'play' ? G.phase : null;
  if (audPhase === 'run' && (ph === 'mini' || ph === 'boss')) sfx('bossIntro', ph === 'mini');
  audPhase = ph;
}
