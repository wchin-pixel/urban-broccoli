// ============================================================
//  RENDER — pseudo-3D canvas drawing. Images come from SPRITES (js/art.js); anything
//  without an image is drawn with shape art, outlined in ink to match the painted sprites.
// ============================================================
const IMG = {};
for (const k in SPRITES) {
  const v = SPRITES[k], d = typeof v === 'string' ? { src: v } : v, im = new Image();
  im.src = d.src; IMG[k] = { im, frames: d.frames || 1, fps: d.fps || 10, white: null, d };
}
const MARKER = '"Permanent Marker", system-ui, sans-serif', STENCIL = '"Black Ops One", system-ui, sans-serif';
const INK = 'rgba(22,14,30,.85)';
let ink = 0; // outline width for the shape helpers below (0 = no outline)

const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let camZ = 0, view = 1, dpr = 1, fogDist = VIEW;
function proj(x, z) { const dz = z - camZ; if (dz < 0.35 || dz > VIEW) return null; const s = F / dz; return { x: W / 2 + x * s, y: HORIZON + CAMH * s, s, dz }; }
const fogA = p => clamp((fogDist - p.dz) / 14, 0, 1);
const hexRGB = h => { const n = parseInt(h.slice(1, 7), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
function mix(a, b, t) { if (a[0] !== '#' || b[0] !== '#') return t < 0.5 ? a : b; const A = hexRGB(a), B = hexRGB(b); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',') + ')'; }
function shade(hex, f) { if (!hex || hex[0] !== '#') return hex; const c = hexRGB(hex).map(v => clamp(Math.round(v * f), 0, 255)); return 'rgb(' + c.join(',') + ')'; }
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function curPal() {
  const R = G.region;
  if (!G.palFrom) return { P: R.pal, R };
  const t = clamp((G.z - G.palFrom.z) / 70, 0, 1);
  if (t >= 1) { G.palFrom = null; return { P: R.pal, R }; }
  const P = {}; for (const k in R.pal) P[k] = mix(G.palFrom.pal[k] || R.pal[k], R.pal[k], t);
  return { P, R: t < 0.5 ? G.palFrom.R : R };
}

function outline() { if (ink) { ctx.lineWidth = ink; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke(); } }
function ellipse(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, 6.2832); ctx.fill(); outline(); }
function rrect(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); else ctx.rect(x, y, w, h); ctx.fill(); outline(); }
function tri(x1, y1, x2, y2, x3, y3) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fill(); outline(); }
function label(t, x, y, size, col, font) {
  ctx.font = Math.round(size) + 'px ' + (font || MARKER);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2.5, size * 0.2); ctx.strokeStyle = 'rgba(16,10,22,.85)'; ctx.lineJoin = 'round';
  ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y);
}
function spr(key) { const s = IMG[key]; return s && s.im.complete && s.im.naturalWidth ? s : null; }
function whiteOf(s) {
  if (!s.white) {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = s.im.naturalWidth; c.height = s.im.naturalHeight;
    x.drawImage(s.im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    s.white = c;
  }
  return s.white;
}
// o: { t (seconds, picks the animation frame), flash, bob (walk phase for single-frame sprites), amp (bob strength), lean (radians), shadow,
//      after(wp, hp): extra drawing in the sprite's own space (origin at the feet, y up is negative) so it moves with the sprite }
function sprite(key, p, h, o) {
  const s = spr(key); if (!s) return false;
  o = o || {};
  const fw = s.im.naturalWidth / s.frames, fh = s.im.naturalHeight, f = Math.floor((o.t || 0) * s.fps) % s.frames;
  const hp = h * p.s, wp = hp * fw / fh;
  if (o.shadow) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ellipse(p.x, p.y, wp * 0.42, wp * 0.12); }
  ctx.save(); ctx.translate(p.x, p.y);
  if (o.bob !== undefined && s.frames === 1) { const a = o.amp || 1; ctx.translate(0, -Math.abs(Math.cos(o.bob)) * hp * 0.035 * a); ctx.rotate(Math.sin(o.bob) * 0.045 * a); }
  if (o.lean) ctx.rotate(o.lean);
  ctx.drawImage(s.im, f * fw, 0, fw, fh, -wp / 2, -hp, wp, hp);
  if (o.flash) { ctx.globalAlpha *= 0.75; ctx.drawImage(whiteOf(s), f * fw, 0, fw, fh, -wp / 2, -hp, wp, hp); }
  if (o.after) o.after(wp, hp);
  ctx.restore();
  return true;
}
function quad(x0, x1, za, zb, col) {
  const a = proj(0, za), b = proj(0, zb); if (!a || !b) return;
  ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(W / 2 + x0 * a.s, a.y + 0.6); ctx.lineTo(W / 2 + x1 * a.s, a.y + 0.6);
  ctx.lineTo(W / 2 + x1 * b.s, b.y); ctx.lineTo(W / 2 + x0 * b.s, b.y); ctx.closePath(); ctx.fill();
}
function zClip(z) { return clamp(z, camZ + 0.4, camZ + VIEW - 0.01); }
function hpBar(p, w, y, f, col) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(p.x - w / 2, y, w, 4); ctx.fillStyle = col || '#ff4a4a'; ctx.fillRect(p.x - w / 2, y, w * clamp(f, 0, 1), 4); }

// ---------- scenery ----------
// The outgoing region's sky stays underneath while the new one fades in over the palette blend.
function drawSky(P) {
  const A = G.palFrom ? G.palFrom.R : null, t = A ? clamp((G.z - G.palFrom.z) / 70, 0, 1) : 1;
  if (A && t < 1) skyLayer(A, P, 1);
  skyLayer(G.region, P, t);
}
function skyLayer(R, P, a) {
  if (a <= 0) return;
  ctx.globalAlpha = a;
  const s = spr('sky:' + R.name);
  if (s) {
    const w = W + 40, h = w * s.im.naturalHeight / s.im.naturalWidth, y = HORIZON - h + 4;
    if (y > -20) { ctx.fillStyle = P.sky1; ctx.fillRect(-20, -20, w, y + 21); }
    ctx.drawImage(s.im, -20, y, w, h);
  } else drawSkyShapes(P, R);
  ctx.globalAlpha = 1;
}
function drawSkyShapes(P, R) {
  let g = ctx.createLinearGradient(0, 0, 0, HORIZON);
  g.addColorStop(0, P.sky1); g.addColorStop(1, P.sky2);
  ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, HORIZON + 21);
  if (R.stars) { ctx.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 70; i++) ctx.fillRect(hash(i) * W, hash(i + 99) * (HORIZON - 40), 1.6, 1.6); }
  ctx.fillStyle = P.hill; ctx.beginPath(); ctx.moveTo(-20, HORIZON);
  const B = HORIZON;
  switch (R.sky) {
    case 'dunes': for (let x = -20; x <= W + 20; x += 15) ctx.lineTo(x, B - 22 - Math.sin(x * 0.008 + 2) * 14 - Math.sin(x * 0.021) * 5); break;
    case 'peaks': for (let i = 0; i <= 12; i++) { const x = i * 50 - 20; ctx.lineTo(x - 25, B - 10 - hash(i) * 10); ctx.lineTo(x, B - 40 - hash(i + 7) * 70); } break;
    case 'city': for (let i = 0; i <= 22; i++) { const x = i * 26 - 20, h = 30 + hash(i) * 110; ctx.lineTo(x, B - h); ctx.lineTo(x + 24, B - h); ctx.lineTo(x + 24, B - 10); } break;
    case 'trees': for (let i = 0; i <= 40; i++) { const x = i * 15 - 20, h = 26 + hash(i) * 34; ctx.lineTo(x, B - 8); ctx.lineTo(x + 7, B - h); ctx.lineTo(x + 14, B - 8); } break;
    case 'crystals': for (let i = 0; i <= 30; i++) { const x = i * 20 - 20, h = 20 + hash(i) * 90; ctx.lineTo(x, B - 6); ctx.lineTo(x + 6, B - h); ctx.lineTo(x + 12, B - 6); } break;
    case 'sea': ctx.lineTo(-20, B - 14); ctx.lineTo(W + 20, B - 14); break;
    case 'clouds': ctx.lineTo(-20, B); break;
    case 'void': for (let i = 0; i <= 26; i++) { const x = i * 22 - 20, h = 10 + hash(i) * 120; ctx.lineTo(x + 4, B - h); ctx.lineTo(x + 11, B - 4); } break;
    default: for (let x = -20; x <= W + 20; x += 20) ctx.lineTo(x, B - 18 - Math.sin(x * 0.013 + 1) * 12 - Math.sin(x * 0.037) * 6);
  }
  ctx.lineTo(W + 20, B); ctx.closePath(); ctx.fill();
  if (R.sky === 'city') { const ga = ctx.globalAlpha; ctx.fillStyle = P.curbB; ctx.globalAlpha = ga * 0.5; for (let i = 0; i < 90; i++) ctx.fillRect(hash(i + 3) * W, B - 10 - hash(i + 50) * 100, 2, 3); ctx.globalAlpha = ga; }
  if (R.sky === 'clouds') { ctx.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 9; i++) ellipse(hash(i) * W, B - 6 - hash(i + 4) * 20, 50 + hash(i + 8) * 40, 16 + hash(i + 2) * 10); }
  if (R.glow || R.sky === 'void') { g = ctx.createLinearGradient(0, B - 90, 0, B); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, R.glow ? 'rgba(255,110,30,.45)' : 'rgba(176,75,255,.35)'); ctx.fillStyle = g; ctx.fillRect(-20, B - 90, W + 40, 90); }
}
function drawGround(P) {
  ctx.fillStyle = P.grass; ctx.fillRect(-20, HORIZON, W + 40, H - HORIZON + 20);
  ctx.fillStyle = P.road; ctx.beginPath(); ctx.moveTo(W / 2 - 400, H + 20); ctx.lineTo(W / 2 + 400, H + 20); ctx.lineTo(W / 2, HORIZON); ctx.fill();
  const BAND = 4, k0 = Math.floor((camZ + 0.4) / BAND);
  for (let k = k0 + Math.ceil(VIEW / BAND); k >= k0; k--) {
    const za = zClip(k * BAND), zb = zClip(k * BAND + BAND); if (zb <= za) continue;
    const a = proj(0, za), b = proj(0, zb); if (!a || !b) continue;
    const odd = k & 1;
    if (odd) { ctx.fillStyle = P.grass2; ctx.fillRect(-20, b.y, W + 40, a.y - b.y + 0.6); }
    quad(-ROAD, ROAD, za, zb, odd ? P.road2 : P.road);
    quad(-ROAD - 0.35, -ROAD, za, zb, odd ? P.curbA : P.curbB);
    quad(ROAD, ROAD + 0.35, za, zb, odd ? P.curbA : P.curbB);
    if (!odd) quad(-0.05, 0.05, za, zb, 'rgba(255,255,255,.5)');
    brushDabs(k, BAND);
  }
}
// painterly texture: soft light and dark dabs pinned to world positions, so they scroll with the road
function brushDabs(k, band) {
  for (let i = 0; i < 9; i++) {
    const h1 = hash(k * 9.1 + i), h2 = hash(k * 3.7 + i * 1.3), h3 = hash(k * 5.3 + i * 2.9);
    const onRoad = i < 3, z = k * band + h1 * band;
    const x = onRoad ? -ROAD + 0.3 + h2 * (2 * ROAD - 0.6) : (h3 < 0.5 ? -1 : 1) * (ROAD + 0.6 + h2 * 7);
    const p = proj(x, z); if (!p) continue;
    ctx.fillStyle = h3 < 0.5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,240,.08)';
    ellipse(p.x, p.y, p.s * (onRoad ? 0.35 : 0.6) * (0.6 + h1), p.s * (onRoad ? 0.03 : 0.07));
  }
}
const PROP_H = { tree: 2.5, cactus: 1.7, pine: 2.3, reed: 1.2, rock: 1, lamp: 2.5, grave: 0.9, crystal: 1.9, palm: 2.5, junk: 1, pylon: 2.7, spire: 3.1 };
function drawProp(type, p, P, side) {
  const s = p.s, x = p.x, y = p.y;
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ellipse(x, y, s * 0.5, s * 0.12);
  if (sprite('prop:' + type, p, PROP_H[type] || 2)) return;
  ink = s > 8 ? Math.max(1, s * 0.03) : 0;
  drawPropShape(type, p, P, side);
  ink = 0;
}
function drawPropShape(type, p, P, side) {
  const s = p.s, x = p.x, y = p.y;
  switch (type) {
    case 'tree': ctx.fillStyle = P.prop2; ctx.fillRect(x - s * 0.1, y - s * 1.2, s * 0.2, s * 1.2); ctx.fillStyle = P.prop; ellipse(x, y - s * 1.6, s * 0.7, s * 0.65); break;
    case 'cactus': ctx.fillStyle = P.prop; rrect(x - s * 0.14, y - s * 1.6, s * 0.28, s * 1.6, s * 0.14); rrect(x - s * 0.5, y - s * 1.1, s * 0.22, s * 0.6, s * 0.1); rrect(x + s * 0.28, y - s * 1.3, s * 0.22, s * 0.6, s * 0.1); ctx.fillRect(x - s * 0.5, y - s * 0.6, s * 0.4, s * 0.16); ctx.fillRect(x + s * 0.1, y - s * 0.8, s * 0.4, s * 0.16); break;
    case 'pine': ctx.fillStyle = P.prop; tri(x - s * 0.7, y - s * 0.3, x + s * 0.7, y - s * 0.3, x, y - s * 1.6); tri(x - s * 0.55, y - s * 1, x + s * 0.55, y - s * 1, x, y - s * 2.2); ctx.fillStyle = P.prop2; tri(x - s * 0.2, y - s * 1.9, x + s * 0.2, y - s * 1.9, x, y - s * 2.2); break;
    case 'reed': ctx.strokeStyle = P.prop; ctx.lineWidth = Math.max(1, s * 0.06); for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x + i * s * 0.12, y); ctx.lineTo(x + i * s * 0.2, y - s * (1 + Math.abs(i) * 0.15)); ctx.stroke(); } ctx.fillStyle = P.prop2; for (let i = -2; i <= 2; i += 2) ellipse(x + i * s * 0.2, y - s * 1.05, s * 0.06, s * 0.18); break;
    case 'rock': ctx.fillStyle = P.prop; ctx.beginPath(); ctx.moveTo(x - s * 0.7, y); ctx.lineTo(x - s * 0.5, y - s * 0.7); ctx.lineTo(x + s * 0.1, y - s * 0.95); ctx.lineTo(x + s * 0.6, y - s * 0.5); ctx.lineTo(x + s * 0.7, y); ctx.fill(); ctx.strokeStyle = P.prop2; ctx.lineWidth = Math.max(1, s * 0.05); ctx.beginPath(); ctx.moveTo(x - s * 0.3, y - s * 0.6); ctx.lineTo(x, y - s * 0.3); ctx.lineTo(x + s * 0.2, y - s * 0.7); ctx.stroke(); break;
    case 'lamp': ctx.fillStyle = P.prop; ctx.fillRect(x - s * 0.05, y - s * 2.4, s * 0.1, s * 2.4); ctx.fillRect(side < 0 ? x : x - s * 0.5, y - s * 2.4, s * 0.5, s * 0.08); ctx.fillStyle = P.prop2; ellipse(side < 0 ? x + s * 0.5 : x - s * 0.5, y - s * 2.3, s * 0.12, s * 0.08); ctx.globalAlpha *= 0.25; ellipse(side < 0 ? x + s * 0.5 : x - s * 0.5, y - s * 2.3, s * 0.4, s * 0.3); ctx.globalAlpha *= 4; break;
    case 'grave': ctx.fillStyle = P.prop; rrect(x - s * 0.3, y - s * 0.8, s * 0.6, s * 0.8, s * 0.25); ctx.fillStyle = P.prop2; ctx.fillRect(x - s * 0.04, y - s * 0.65, s * 0.08, s * 0.4); ctx.fillRect(x - s * 0.14, y - s * 0.55, s * 0.28, s * 0.07); break;
    case 'crystal': ctx.fillStyle = P.prop; tri(x - s * 0.3, y, x + s * 0.3, y, x + s * 0.05, y - s * 1.8); ctx.fillStyle = P.prop2; tri(x + s * 0.1, y, x + s * 0.5, y, x + s * 0.4, y - s * 1.1); ctx.globalAlpha *= 0.4; ctx.fillStyle = '#fff'; tri(x - s * 0.1, y - s * 0.2, x + s * 0.02, y - s * 0.2, x + s * 0.05, y - s * 1.5); ctx.globalAlpha /= 0.4; break;
    case 'palm': ctx.strokeStyle = P.prop2; ctx.lineWidth = Math.max(1, s * 0.14); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + s * 0.3 * side, y - s * 1.2, x + s * 0.1 * side, y - s * 2.2); ctx.stroke(); ctx.fillStyle = P.prop; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.6; ellipse(x + s * 0.1 * side + Math.cos(a) * s * 0.5, y - s * 2.2 + Math.sin(a) * s * 0.2 + s * 0.15, s * 0.5, s * 0.1); } break;
    case 'junk': ctx.fillStyle = P.prop; ctx.fillRect(x - s * 0.6, y - s * 0.5, s * 0.7, s * 0.5); ctx.fillStyle = P.prop2; ctx.fillRect(x - s * 0.2, y - s * 0.9, s * 0.6, s * 0.4); ctx.fillStyle = '#222'; ellipse(x + s * 0.4, y - s * 0.25, s * 0.25, s * 0.25); break;
    case 'pylon': ctx.fillStyle = P.prop; ctx.fillRect(x - s * 0.08, y - s * 2.6, s * 0.16, s * 2.6); ctx.fillStyle = (Math.floor(G.t * 2) % 2) ? P.prop2 : '#555'; ellipse(x, y - s * 2.6, s * 0.12, s * 0.12); break;
    case 'spire': ctx.fillStyle = P.prop; tri(x - s * 0.25, y, x + s * 0.25, y, x, y - s * 3); ctx.fillStyle = P.prop2; ellipse(x, y - s * 3, s * 0.1, s * 0.1); break;
  }
}

// ---------- characters ----------
// Generic body drawer. away = seen from behind (the player).
function body(shape, p, h, r, col, acc, flash, ph, feat, away) {
  const s = p.s, H_ = h * s, Wd = r * 2 * s, x = p.x, y = p.y, F_ = flash ? '#fff' : null;
  const C1 = F_ || col, C2 = F_ || shade(col, 0.6), A = F_ || acc || '#ffde3a';
  feat = feat || [];
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ellipse(x, y, Wd * 0.75, Wd * 0.22);
  ink = s > 8 ? Math.max(1, s * 0.035) : 0;
  bodyShape(shape, x, y, s, H_, Wd, h, col, acc, F_, C1, C2, A, ph, feat, away);
  ink = 0;
  if (feat.includes('glow')) { ctx.globalAlpha *= 0.25; ctx.fillStyle = A; ellipse(x, y - H_ * 0.5, Wd, H_ * 0.6); ctx.globalAlpha *= 4; }
}
function bodyShape(shape, x, y, s, H_, Wd, h, col, acc, F_, C1, C2, A, ph, feat, away) {
  switch (shape) {
    case 'blob': {
      const sq = 1 + Math.sin(ph) * 0.06;
      ctx.fillStyle = C1; ellipse(x, y - H_ * 0.45 * sq, Wd * 0.6 / sq, H_ * 0.47 * sq);
      if (feat.includes('spikes')) { ctx.fillStyle = A; for (let i = 0; i < 7; i++) { const a = Math.PI + i * Math.PI / 6; const cx = x + Math.cos(a) * Wd * 0.6, cy = y - H_ * 0.45 + Math.sin(a) * H_ * 0.47; tri(cx - Wd * 0.06, cy, cx + Wd * 0.06, cy, cx + Math.cos(a) * Wd * 0.15, cy + Math.sin(a) * Wd * 0.15); } }
      eyes(x, y - H_ * 0.55, Wd, feat.includes('eyes3') ? 3 : 2, A, away);
      break;
    }
    case 'beast': {
      const legH = H_ * 0.35, sw = Math.sin(ph) * legH * 0.25;
      ctx.fillStyle = C2; for (const o of [-0.45, -0.18, 0.18, 0.45]) ctx.fillRect(x + o * Wd - Wd * 0.07, y - legH + (o > 0 ? sw : -sw), Wd * 0.14, legH);
      ctx.fillStyle = C1; ellipse(x, y - H_ * 0.55, Wd * 0.62, H_ * 0.28);
      if (!away) { ellipse(x, y - H_ * 0.5, Wd * 0.3, H_ * 0.26); tri(x - Wd * 0.28, y - H_ * 0.7, x - Wd * 0.1, y - H_ * 0.72, x - Wd * 0.24, y - H_ * 0.98); tri(x + Wd * 0.28, y - H_ * 0.7, x + Wd * 0.1, y - H_ * 0.72, x + Wd * 0.24, y - H_ * 0.98); eyes(x, y - H_ * 0.55, Wd * 0.6, feat.includes('eyes3') ? 3 : 2, A, false); }
      break;
    }
    case 'mech': {
      const legH = H_ * 0.32, sw = Math.sin(ph) * legH * 0.12;
      ctx.fillStyle = C2; ctx.fillRect(x - Wd * 0.38, y - legH + sw, Wd * 0.25, legH - sw); ctx.fillRect(x + Wd * 0.13, y - legH - sw, Wd * 0.25, legH + sw);
      ctx.fillStyle = C1; rrect(x - Wd * 0.55, y - H_ * 0.86, Wd * 1.1, H_ * 0.56, Wd * 0.08);
      ctx.fillStyle = C2; ctx.fillRect(x - Wd * 0.75, y - H_ * 0.86, Wd * 0.22, H_ * 0.25); ctx.fillRect(x + Wd * 0.53, y - H_ * 0.86, Wd * 0.22, H_ * 0.25);
      ctx.fillStyle = C1; rrect(x - Wd * 0.28, y - H_, Wd * 0.56, H_ * 0.16, Wd * 0.05);
      if (!away) { ctx.fillStyle = A; ctx.fillRect(x - Wd * 0.22, y - H_ * 0.95, Wd * 0.44, H_ * 0.05); }
      if (feat.includes('spikes')) { ctx.fillStyle = A; tri(x - Wd * 0.75, y - H_ * 0.86, x - Wd * 0.55, y - H_ * 0.86, x - Wd * 0.68, y - H_ * 1.02); tri(x + Wd * 0.75, y - H_ * 0.86, x + Wd * 0.55, y - H_ * 0.86, x + Wd * 0.68, y - H_ * 1.02); }
      break;
    }
    case 'orb': {
      const cy = y - H_ * 0.55 - Math.sin(ph) * s * 0.1;
      ctx.fillStyle = C1; ellipse(x, cy, Wd * 0.6, Wd * 0.6);
      ctx.fillStyle = C2; ellipse(x, cy + Wd * 0.25, Wd * 0.45, Wd * 0.18);
      ctx.fillStyle = flash ? '#fff' : '#fff'; ellipse(x, cy - Wd * 0.05, Wd * 0.26, Wd * 0.26);
      ctx.fillStyle = A; ellipse(x, cy - Wd * 0.05, Wd * 0.14, Wd * 0.14);
      if (feat.includes('crown')) crown(x, cy - Wd * 0.55, Wd * 0.5);
      break;
    }
    case 'crawler': {
      ctx.strokeStyle = C2; ctx.lineWidth = Math.max(1, Wd * 0.07);
      for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) { const lx = x + sd * Wd * (0.3 + i * 0.1), kick = Math.sin(ph + i + (sd > 0 ? 1 : 0)) * Wd * 0.08; ctx.beginPath(); ctx.moveTo(lx, y - H_ * 0.45); ctx.lineTo(lx + sd * Wd * 0.4, y - H_ * 0.7 + kick); ctx.lineTo(lx + sd * Wd * 0.55, y); ctx.stroke(); }
      ctx.fillStyle = C1; ellipse(x, y - H_ * 0.5, Wd * 0.55, H_ * 0.4);
      if (!away) eyes(x, y - H_ * 0.55, Wd * 0.8, feat.includes('eyes3') ? 3 : 2, A, false);
      break;
    }
    case 'worm': {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), sz = Wd * (0.55 - t * 0.18), cx = x + Math.sin(ph * 0.7 + t * 2.5) * Wd * 0.25 * t, cy = y - sz - t * H_ * 0.7;
        ctx.fillStyle = i % 2 ? C2 : C1; ellipse(cx, cy, sz, sz * 0.85);
        if (i === n - 1) { if (!away) { ctx.fillStyle = '#1a0a0a'; ellipse(cx, cy + sz * 0.25, sz * 0.5, sz * 0.25); eyes(cx, cy - sz * 0.25, sz * 1.4, feat.includes('eyes3') ? 3 : 2, A, false); } }
      }
      break;
    }
    default: { // human
      const legH = H_ * 0.36, sw = Math.sin(ph) * H_ * 0.06;
      ctx.fillStyle = C2; rrect(x - Wd * 0.36, y - legH + sw, Wd * 0.3, legH - sw, Wd * 0.1); rrect(x + Wd * 0.06, y - legH - sw, Wd * 0.3, legH + sw, Wd * 0.1);
      ctx.fillStyle = C1; rrect(x - Wd / 2, y - H_ * 0.8, Wd, H_ * 0.48, Wd * 0.25);
      ctx.fillStyle = F_ || (away ? shade(col, 0.45) : '#ffd2a1'); ellipse(x, y - H_ * 0.88, Wd * 0.33, Wd * 0.33);
      if (acc && !away) { ctx.fillStyle = A; ctx.fillRect(x - Wd * 0.3, y - H_ * 0.93, Wd * 0.6, Wd * 0.1); }
      if (feat.includes('shield') && !away) { ctx.fillStyle = F_ || shade(acc || '#9ab8ff', 0.9); rrect(x - Wd * 0.75, y - H_ * 0.75, Wd * 0.55, H_ * 0.55, Wd * 0.1); }
      if (feat.includes('horns')) { ctx.fillStyle = '#e8e2d0'; const hy = y - H_ * 0.9, hs = Wd * 0.33; tri(x - hs * 0.8, hy - hs * 0.3, x - hs * 1.7, hy - hs * 2, x - hs * 0.3, hy - hs * 0.8); tri(x + hs * 0.8, hy - hs * 0.3, x + hs * 1.7, hy - hs * 2, x + hs * 0.3, hy - hs * 0.8); }
      if (feat.includes('crown')) crown(x, y - H_ * 1.1, Wd * 0.4);
      if (!away && !feat.includes('shield') && h < 2.5) { ctx.fillStyle = '#2a2a30'; ctx.fillRect(x - Wd * 0.62, y - H_ * 0.62, Wd * 0.5, Wd * 0.16); }
      if (!away && h >= 2.5) eyes(x, y - H_ * 0.88, Wd * 0.6, 2, A, false);
    }
  }
}
function eyes(x, y, w, n, c, away) {
  if (away) return; ctx.fillStyle = c;
  const k = ink; ink = 0;
  for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * w * 0.28; ellipse(x + o, y, w * 0.08, w * 0.06); }
  ink = k;
}
function crown(x, y, w) { ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x - w, y - w * 0.6); ctx.lineTo(x - w * 0.5, y - w * 0.25); ctx.lineTo(x, y - w * 0.8); ctx.lineTo(x + w * 0.5, y - w * 0.25); ctx.lineTo(x + w, y - w * 0.6); ctx.lineTo(x + w, y); ctx.fill(); }

function drawPlayer() {
  const p = proj(G.px, G.z); if (!p) return;
  if (G.inv > 0 && Math.floor(G.t * 20) % 2) ctx.globalAlpha = 0.45;
  // run-cycle frames advance with distance, so the hero stands still whenever the road stops
  const pk = G.runV > 0 || !IMG['player:idle'] ? 'player' : 'player:idle';
  // hero art is drawn larger than the hitbox (heroScale is visual only); single images get a footstep bounce and lean into steering
  const hero = spr(pk), hs = hero ? C.heroScale : 1, run = G.runV > 0;
  let gunsDone = false;
  const after = hero && G.dual ? (wp, hp) => { gunsDone = heroGuns(hero, wp, hp); } : null;
  if (!sprite(pk, p, 1.3 * hs, { t: pk === 'player' ? G.z / C.runSpeed : G.t, shadow: true, bob: run ? G.z / C.runSpeed * 9 : G.t * 1.6, amp: run ? 1.2 : 0.25, lean: clamp((G.tx - G.px) * 0.1, -0.12, 0.12), after })) {
    body('human', p, 1.3, PLAYER_R, '#2f7bf0', null, false, G.runV > 0 ? G.t * 14 : 0, [], true);
    const s = p.s; ctx.fillStyle = '#2a2a30'; ctx.fillRect(p.x + s * 0.18, p.y - s * 1.27, s * 0.12, s * 0.55);
  }
  // dual wield fallback: extra guns as bars (left hand, then over each shoulder)
  const s = p.s * hs, gc = G.s ? G.s.w.col : '#ffe14d';
  const extra = [[-0.3, 1.27, 0.55], [0.3, 1.62, 0.4], [-0.42, 1.62, 0.4]];
  for (let i = 0; i < (gunsDone ? 0 : Math.min(G.dual, 3)); i++) {
    const [ox, oy, len] = extra[i];
    if (G.s && sprite('gun:' + G.s.w.name, { x: p.x + (ox + 0.06) * s, y: p.y - (oy - len) * s, s }, len)) continue;
    ctx.fillStyle = '#2a2a30'; ctx.fillRect(p.x + ox * s, p.y - oy * s, s * 0.12, s * len);
    ctx.fillStyle = gc; ctx.fillRect(p.x + ox * s, p.y - oy * s, s * 0.12, s * 0.06);
  }
  ctx.globalAlpha = 1;
  if (G.shields > 0) { ctx.strokeStyle = 'rgba(124,196,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p.x, p.y - s * 0.65, s * 0.55, s * 0.8, 0, 0, 6.28); ctx.stroke(); }
  if (C.showHitboxes) box(G.px, G.z, PLAYER_R, PLAYER_R, '#0f0');
}
// Dual wield on hero art: copies of the gun sprite at the hero's `mounts` (fractions of the image, see js/art.js).
function heroGuns(hero, wp, hp) {
  const g = (G.s && spr('gun:' + G.s.w.name)) || spr('gun'), ms = hero.d.mounts;
  if (!g || !ms) return false;
  const k = hp / hero.im.naturalHeight;
  for (let i = 0; i < Math.min(G.dual, ms.length); i++) {
    const m = ms[i], sc = k * (m.scale || 1), gw = g.im.naturalWidth * sc, gh = g.im.naturalHeight * sc, pv = m.pivot || g.d.grip || [0.5, 0.5];
    ctx.save(); ctx.translate((m.at[0] - 0.5) * wp, (m.at[1] - 1) * hp);
    if (m.rot) ctx.rotate(m.rot);
    if (m.flip) ctx.scale(-1, 1);
    ctx.drawImage(g.im, -pv[0] * gw, -pv[1] * gh, gw, gh);
    ctx.restore();
  }
  return true;
}
function drawEnemy(e) {
  const p0 = proj(e.x, e.z); if (!p0) return;
  const p = e.y > 0 ? { x: p0.x, y: p0.y - e.y * p0.s, s: p0.s, dz: p0.dz } : p0;
  const fly = e.d.fly ? p0.s * 0.5 : 0;
  ctx.globalAlpha = fogA(p0);
  const pp = fly ? { x: p.x, y: p.y - fly, s: p.s, dz: p.dz } : p;
  const flash = e.hit > 0 || (e.fuse > 0 && Math.floor(G.t * 20) % 2), ph = e.active ? G.t * 10 + e.ph : 0;
  if (!sprite(IMG[e.d.n] ? e.d.n : e.key, pp, e.h, { t: e.t, flash, bob: ph * 0.6, shadow: !fly && !e.y }))
    body(e.d.s, pp, e.h, e.r * 1.1, e.d.c, e.d.a, flash, ph, e.d.feat, false);
  if (e.elite) { ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p0.x, p0.y, e.r * 1.4 * p0.s, e.r * 0.45 * p0.s, 0, 0, 6.28); ctx.stroke(); }
  if ((e.hp < e.maxHp && !e.swarm) || e.elite) {
    const w = Math.max(10, e.r * 2.2 * p.s), y = pp.y - e.h * p.s - 8;
    hpBar(pp, w, y, e.hp / e.maxHp);
    if (e.elite && p.s > 10) label(fmt(Math.ceil(e.hp)), pp.x, y - 6, Math.max(10, p.s * 0.28), '#fff');
  }
  ctx.globalAlpha = 1;
  if (C.showHitboxes) box(e.x, e.z, e.r, e.r, '#f0f');
}
function drawBoss(b) {
  const p = proj(b.x, b.z); if (!p) return;
  ctx.globalAlpha = fogA(p);
  const tele = b.chg && b.chg.ph === 'tele';
  const pp = tele ? { x: p.x + rnd(-3, 3), y: p.y, s: p.s, dz: p.dz } : p;
  const flash = (b.hit > 0 && Math.floor(G.t * 24) % 4 === 0) || (tele && Math.floor(G.t * 16) % 2);
  if (!sprite('boss:' + b.d.n, pp, b.h, { t: b.t, flash, bob: b.t * 3, shadow: true }))
    body(b.d.s, pp, b.h, b.r * 0.85, b.d.c, b.d.a, flash, b.t * 5, b.d.feat, false);
  if (b.p2) { ctx.globalAlpha *= 0.18 + Math.sin(G.t * 8) * 0.06; ctx.fillStyle = '#ff3a2a'; ellipse(p.x, p.y - b.h * p.s * 0.5, b.r * 1.2 * p.s, b.h * 0.6 * p.s); ctx.globalAlpha = fogA(p); }
  if (b.shieldT > 0) { ctx.strokeStyle = 'rgba(120,220,255,.85)'; ctx.fillStyle = 'rgba(120,220,255,.15)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(p.x, p.y - b.h * p.s * 0.5, b.r * 1.3 * p.s, b.h * 0.65 * p.s, 0, 0, 6.28); ctx.fill(); ctx.stroke(); }
  if (p.s > 6) label(b.d.n, p.x, p.y - b.h * p.s - p.s * 0.9, Math.max(10, p.s * 0.3), b.mini ? '#ffd23a' : '#ff6060', STENCIL);
  ctx.globalAlpha = 1;
  if (C.showHitboxes) box(b.x, b.z, b.r, 0.9, '#f80');
}
function drawBarrel(b) {
  const p = proj(b.x, b.z); if (!p) return;
  ctx.globalAlpha = fogA(p);
  const s = p.s, w = BARREL_R * 2 * s, h = 1.15 * s;
  const col = { weapon: '#f39a1e', coins: '#e6c229', explode: '#d93a32', heal: '#3fbf6a', shield: '#2f8cf0' }[b.reward];
  const bo = { flash: b.hit > 0, shadow: true };
  if (!sprite('barrel:' + b.reward, p, 1.15, bo) && !sprite('barrel', p, 1.15, bo)) {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ellipse(p.x, p.y, w * 0.6, w * 0.18);
    ctx.fillStyle = b.hit > 0 ? '#fff' : col; ctx.fillRect(p.x - w / 2, p.y - h, w, h); ellipse(p.x, p.y, w / 2, w * 0.14);
    ctx.fillStyle = shade(col, 0.7); ctx.fillRect(p.x - w / 2, p.y - h * 0.72, w, h * 0.07); ctx.fillRect(p.x - w / 2, p.y - h * 0.3, w, h * 0.07);
    ctx.fillStyle = shade(col, 1.25); ellipse(p.x, p.y - h, w / 2, w * 0.14);
  }
  label(fmt(Math.ceil(b.hp)), p.x, p.y - h * 0.42, Math.max(9, s * 0.36), '#fff');
  if (s > 9) {
    let t, tc = '#fff';
    if (b.reward === 'weapon') {
      const gun = WEAPONS[b.gun].name;
      if (b.gun === G.weapon) { t = G.dual < C.maxDual ? (DUAL_NAMES[G.dual + 1] || 'DUAL') + ' ' + gun : 'COINS'; tc = '#ffcf3a'; }
      else t = b.gun > G.weapon ? gun : 'COINS';
    } else t = { coins: 'COINS', explode: 'BOOM', heal: 'HEAL', shield: 'SHIELD' }[b.reward];
    label(t, p.x, p.y - h - s * 0.3, Math.max(8, s * 0.24), tc);
  }
  ctx.globalAlpha = 1;
}
function drawGate(g) {
  const p = proj(0, g.z); if (!p) return;
  const s = p.s, top = p.y - 2.4 * s;
  ctx.globalAlpha = fogA(p) * g.fade;
  g.sides.forEach((sd, i) => {
    const x0 = W / 2 + (i ? 0.06 : -ROAD) * s, x1 = W / 2 + (i ? ROAD : -0.06) * s, good = sd.value >= 0;
    ctx.fillStyle = sd.flash > 0 ? 'rgba(255,255,255,.6)' : good ? 'rgba(40,140,255,0.42)' : 'rgba(240,55,55,0.42)';
    ctx.fillRect(x0, top, x1 - x0, p.y - top);
    ctx.fillStyle = good ? '#1c6fd6' : '#c62828'; ctx.fillRect(x0, top, x1 - x0, Math.max(2, s * 0.12));
    const d = GATES[sd.type];
    if (d && s > 6) {
      const v = Math.trunc(sd.value);
      label((v >= 0 ? '+' : '') + v + d.suffix, (x0 + x1) / 2, top + (p.y - top) * 0.4, Math.max(9, s * 0.6), '#fff');
      label(d.label, (x0 + x1) / 2, top + (p.y - top) * 0.62, Math.max(7, s * 0.24), '#fff');
    }
  });
  ctx.fillStyle = '#eee';
  for (const x of [-ROAD - 0.1, -0.06, ROAD + 0.1]) ctx.fillRect(W / 2 + x * s - s * 0.07, top, s * 0.14, p.y - top);
  ctx.globalAlpha = 1;
}

// ---------- hazards ----------
function drawHazard(h) {
  const d = h.d;
  switch (h.k) {
    case 'spikes': {
      const z0 = zClip(h.z0), z1 = zClip(h.z1); if (z1 <= z0) return;
      const pa = proj(0, z0); if (!pa) return; ctx.globalAlpha = fogA(pa);
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctxQuad(h.x0, h.x1, z0, z1);
      ctx.fillStyle = d.c;
      for (let z = h.z1 - 0.35; z > h.z0; z -= 0.7) for (let x = h.x0 + 0.22; x < h.x1; x += 0.45) {
        const p = proj(x, z); if (!p) continue; const s = p.s;
        if (d.style === 'cactus') { ctx.fillStyle = d.c; ellipse(p.x, p.y - s * 0.18, s * 0.16, s * 0.2); }
        else if (d.style === 'bone') { ctx.fillStyle = d.c; ctx.fillRect(p.x - s * 0.18, p.y - s * 0.08, s * 0.36, s * 0.07); ellipse(p.x - s * 0.18, p.y - s * 0.05, s * 0.05, s * 0.05); }
        else { ctx.fillStyle = d.c; tri(p.x - s * 0.13, p.y, p.x + s * 0.13, p.y, p.x, p.y - s * (d.style === 'crystal' ? 0.55 : 0.4)); }
      }
      ctx.globalAlpha = 1; break;
    }
    case 'pool': {
      const z0 = zClip(h.z0), z1 = zClip(h.z1); if (z1 <= z0) return;
      const pa = proj(0, z0); if (!pa) return; ctx.globalAlpha = fogA(pa);
      ctx.fillStyle = d.c; ctxQuad(h.x0, h.x1, z0, z1);
      if (d.fx === 'dot') { ctx.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 5; i++) { const p = proj(h.x0 + (h.x1 - h.x0) * hash(i + h.z0), h.z0 + (h.z1 - h.z0) * hash(i * 3 + h.z0)); if (p) ellipse(p.x, p.y, p.s * 0.1 * (1 + Math.sin(G.t * 4 + i)), p.s * 0.04); } }
      if (d.fx === 'slip') { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5; for (let i = 0; i < 4; i++) { const a = proj(h.x0 + 0.3 + i * 0.6, z0 + 0.5), b = proj(h.x0 + 0.8 + i * 0.6, Math.min(z1, z0 + 2)); if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); } } }
      ctx.globalAlpha = 1; break;
    }
    case 'wall': {
      const p = proj(0, h.z); if (!p) return; ctx.globalAlpha = fogA(p);
      const s = p.s, top = p.y - 1.3 * s;
      for (const [a, b] of [[-ROAD - 0.35, h.gx - h.gw / 2], [h.gx + h.gw / 2, ROAD + 0.35]]) {
        if (b - a < 0.05) continue;
        const x0 = W / 2 + a * s, x1 = W / 2 + b * s;
        ctx.fillStyle = shade(d.c, 1.25); ctx.fillRect(x0, top - s * 0.15, x1 - x0, s * 0.15);
        ctx.fillStyle = d.c; ctx.fillRect(x0, top, x1 - x0, p.y - top);
        ctx.fillStyle = shade(d.c, 0.75); for (let x = a + 0.5; x < b; x += 0.7) ctx.fillRect(W / 2 + x * s, top, Math.max(1, s * 0.05), p.y - top);
      }
      ctx.globalAlpha = 1; break;
    }
    case 'roller': {
      const p = proj(h.x, h.z); if (!p) return; ctx.globalAlpha = fogA(p);
      const s = p.s, r = h.r * s, cy = p.y - r, st = d.st, flash = h.hit > 0;
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ellipse(p.x, p.y, r, r * 0.25);
      if (st === 'car') { ctx.fillStyle = flash ? '#fff' : d.c; rrect(p.x - r * 1.3, p.y - r * 1.4, r * 2.6, r * 1.1, r * 0.2); ctx.fillStyle = '#223'; rrect(p.x - r, p.y - r * 2, r * 2, r * 0.7, r * 0.2); ctx.fillStyle = '#fff6a0'; ellipse(p.x - r * 0.9, p.y - r * 0.9, r * 0.2, r * 0.14); ellipse(p.x + r * 0.9, p.y - r * 0.9, r * 0.2, r * 0.14); ctx.fillStyle = '#111'; ctx.fillRect(p.x - r * 1.2, p.y - r * 0.3, r * 0.5, r * 0.3); ctx.fillRect(p.x + r * 0.7, p.y - r * 0.3, r * 0.5, r * 0.3); }
      else if (st === 'log') { ctx.fillStyle = flash ? '#fff' : d.c; ctx.fillRect(p.x - r * 1.5, cy - r * 0.8, r * 3, r * 1.6); ctx.fillStyle = shade(d.c, 1.3); ellipse(p.x - r * 1.5, cy, r * 0.3, r * 0.8); ellipse(p.x + r * 1.5, cy, r * 0.3, r * 0.8); ctx.strokeStyle = shade(d.c, 0.6); ctx.lineWidth = Math.max(1, s * 0.04); const o = (h.rot % 1) * r * 0.6; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(p.x - r * 1.4, cy + i * r * 0.5 + o * 0.3); ctx.lineTo(p.x + r * 1.4, cy + i * r * 0.5 + o * 0.3); ctx.stroke(); } }
      else if (st === 'tire') { ctx.fillStyle = flash ? '#fff' : d.c; ellipse(p.x, cy, r * 0.55, r); ctx.fillStyle = '#555'; ellipse(p.x, cy, r * 0.25, r * 0.45); }
      else { ctx.fillStyle = flash ? '#fff' : d.c; ellipse(p.x, cy, r, r); ctx.strokeStyle = shade(d.c, 0.6); ctx.lineWidth = Math.max(1, s * 0.05); ctx.beginPath(); ctx.arc(p.x, cy, r * 0.6, h.rot, h.rot + 1.5); ctx.stroke(); }
      if (h.hp < h.maxHp) hpBar(p, r * 2, p.y - r * 2.3, h.hp / h.maxHp);
      ctx.globalAlpha = 1; break;
    }
    case 'mine': {
      const p = proj(h.x, h.z); if (!p) return; ctx.globalAlpha = fogA(p);
      const s = p.s; ctx.fillStyle = d.c; ellipse(p.x, p.y - s * 0.08, s * 0.28, s * 0.12);
      ctx.fillStyle = shade(d.c, 0.6); ellipse(p.x, p.y - s * 0.14, s * 0.18, s * 0.08);
      const blink = h.fuse > 0 ? Math.floor(G.t * 20) % 2 : Math.floor(G.t * 3) % 2;
      ctx.fillStyle = blink ? '#ff2a2a' : '#5a0a0a'; ellipse(p.x, p.y - s * 0.2, s * 0.06, s * 0.05);
      ctx.globalAlpha = 1; break;
    }
    case 'laser': {
      const p = proj(0, h.z); if (!p) return; ctx.globalAlpha = fogA(p);
      const s = p.s, y = p.y - 0.7 * s, warn = h.per - h.t < 0.45;
      ctx.fillStyle = '#444'; for (const x of [-ROAD - 0.2, 0, ROAD + 0.2]) ctx.fillRect(W / 2 + x * s - s * 0.07, p.y - 1.1 * s, s * 0.14, 1.1 * s);
      const on = h.side ? [0.07, ROAD + 0.2] : [-ROAD - 0.2, -0.07], off = h.side ? [-ROAD - 0.2, -0.07] : [0.07, ROAD + 0.2];
      ctx.strokeStyle = d.c; ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2, s * 0.12); ctx.globalAlpha *= warn && Math.floor(G.t * 16) % 2 ? 0.4 : 1;
      ctx.beginPath(); ctx.moveTo(W / 2 + on[0] * s, y); ctx.lineTo(W / 2 + on[1] * s, y); ctx.stroke();
      ctx.globalAlpha = fogA(p);
      if (warn) { ctx.lineWidth = Math.max(1, s * 0.03); ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(W / 2 + off[0] * s, y); ctx.lineTo(W / 2 + off[1] * s, y); ctx.stroke(); ctx.setLineDash([]); }
      ctx.globalAlpha = 1; break;
    }
    case 'turret': {
      const p = proj(h.x, h.z); if (!p) return; ctx.globalAlpha = fogA(p);
      const s = p.s; ctx.fillStyle = shade(d.c, 0.7); ctx.fillRect(p.x - s * 0.2, p.y - s * 0.9, s * 0.4, s * 0.9);
      ctx.fillStyle = h.hit > 0 ? '#fff' : d.c; rrect(p.x - s * 0.4, p.y - s * 1.4, s * 0.8, s * 0.55, s * 0.1);
      ctx.fillStyle = '#222'; const dir = h.x < 0 ? 1 : -1; ctx.fillRect(dir > 0 ? p.x : p.x - s * 0.7, p.y - s * 1.2, s * 0.7, s * 0.14);
      ctx.fillStyle = h.cd < 0.3 ? '#ff3a3a' : '#7a1a1a'; ellipse(p.x, p.y - s * 1.25, s * 0.08, s * 0.08);
      if (h.hp < h.maxHp) hpBar(p, s * 0.9, p.y - s * 1.65, h.hp / h.maxHp);
      ctx.globalAlpha = 1; break;
    }
    case 'geyser': {
      const p = proj(h.x, h.z); if (!p) return; ctx.globalAlpha = fogA(p);
      const s = p.s; ctx.fillStyle = '#1a1210'; ellipse(p.x, p.y, s * 0.5, s * 0.16);
      if (h.t < GEY_WARN) { ctx.fillStyle = 'rgba(255,255,255,.25)'; ellipse(p.x, p.y - s * 0.2 - (h.t / GEY_WARN) * s * 0.3, s * 0.3, s * 0.15); if (h.t > GEY_WARN * 0.4) { ctx.fillStyle = d.c; ctx.globalAlpha *= 0.5; ellipse(p.x, p.y, s * 0.4, s * 0.12); } }
      else if (h.t < GEY_WARN + GEY_ON) { const g = ctx.createLinearGradient(0, p.y - s * 2.6, 0, p.y); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.3, d.c); g.addColorStop(1, '#fff3c0'); ctx.fillStyle = g; ctx.fillRect(p.x - s * 0.35, p.y - s * 2.6, s * 0.7, s * 2.6); }
      ctx.globalAlpha = 1; break;
    }
  }
}
function ctxQuad(x0, x1, za, zb) {
  const a = proj(0, za), b = proj(0, zb); if (!a || !b) return;
  ctx.beginPath(); ctx.moveTo(W / 2 + x0 * a.s, a.y); ctx.lineTo(W / 2 + x1 * a.s, a.y); ctx.lineTo(W / 2 + x1 * b.s, b.y); ctx.lineTo(W / 2 + x0 * b.s, b.y); ctx.closePath(); ctx.fill();
}
function drawMark(m) {
  const p = proj(m.x, m.z); if (!p) return;
  const f = clamp(m.t / m.delay, 0, 1), rx = m.rad * p.s, ry = rx * 0.3;
  ctx.strokeStyle = m.c; ctx.lineWidth = 2; ctx.globalAlpha = 0.9;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, 0, 0, 6.28); ctx.stroke();
  ctx.fillStyle = m.c; ctx.globalAlpha = 0.25 + f * 0.25; ellipse(p.x, p.y, rx * f, ry * f);
  ctx.globalAlpha = 1; const fy = p.y - (1 - f) * 9 * p.s;
  ctx.fillStyle = m.c; ellipse(p.x, fy, p.s * 0.22, p.s * 0.3);
}
function drawWave(w) {
  const p = proj(0, w.z); if (!p) return;
  const s = p.s, top = p.y - 0.6 * s;
  ctx.fillStyle = w.c; ctx.globalAlpha = 0.8;
  const a = -ROAD, b = w.gx - w.gw / 2, c = w.gx + w.gw / 2, d = ROAD;
  if (b > a) ctx.fillRect(W / 2 + a * s, top, (b - a) * s, p.y - top);
  if (d > c) ctx.fillRect(W / 2 + c * s, top, (d - c) * s, p.y - top);
  ctx.globalAlpha = 1;
}
function drawBeams() {
  for (const b of G.beams) {
    const za = zClip(G.z - 3), zb = zClip(b.z); if (zb <= za) continue;
    const active = b.t > b.warn;
    ctx.fillStyle = b.c; ctx.globalAlpha = active ? 0.75 : (Math.floor(G.t * 12) % 2 ? 0.25 : 0.12);
    const half = active ? b.w / 2 : b.w / 2;
    ctxQuad(b.x - half, b.x + half, za, zb);
    if (active) { ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.6; ctxQuad(b.x - half * 0.3, b.x + half * 0.3, za, zb); }
    ctx.globalAlpha = 1;
  }
}
function drawBullet(b) {
  const p0 = proj(b.x, b.z), p1 = proj(b.x - b.vx * 0.012, b.z - 0.7); if (!p0 || !p1) return;
  const lw = Math.max(1.5, 0.11 * p0.s);
  ctx.strokeStyle = b.c; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(p0.x, p0.y - 0.75 * p0.s); ctx.lineTo(p1.x, p1.y - 0.75 * p1.s);
  ctx.globalAlpha = 0.28; ctx.lineWidth = lw * 2.8; ctx.stroke();
  ctx.globalAlpha = 1; ctx.lineWidth = lw; ctx.stroke();
}
// paint splat left on the road by a kill: a main blob, satellite drops and a few streaks
function drawSplat(sp) {
  const p = proj(sp.x, sp.z); if (!p) return;
  const s = p.s, r = sp.r * s;
  ctx.globalAlpha = clamp(sp.life, 0, 1) * 0.8 * fogA(p); ctx.fillStyle = sp.c;
  ellipse(p.x, p.y, r, r * 0.32);
  for (let i = 0; i < 6; i++) {
    const a = hash(sp.seed + i) * 6.28, d = r * (0.9 + hash(sp.seed + i + 9) * 0.9), rr = r * (0.12 + hash(sp.seed + i + 3) * 0.2);
    ellipse(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.32, rr, rr * 0.4);
    if (i < 3) ellipse(p.x + Math.cos(a) * d * 0.55, p.y + Math.sin(a) * d * 0.18, rr * 1.6, rr * 0.25);
  }
  ctx.globalAlpha = 1;
}
function drawEProj(e) {
  const p = proj(e.x, e.z); if (!p) return;
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ellipse(p.x, p.y, p.s * 0.2, p.s * 0.06);
  ctx.globalAlpha = 0.35; ctx.fillStyle = e.c; ellipse(p.x, p.y - p.s, p.s * 0.4, p.s * 0.4);
  ctx.globalAlpha = 1; ellipse(p.x, p.y - p.s, p.s * 0.22, p.s * 0.22);
  ctx.fillStyle = '#fff'; ellipse(p.x, p.y - p.s, p.s * 0.09, p.s * 0.09);
}
function drawPart(pt) {
  const p = proj(pt.x, pt.z); if (!p) return;
  if (pt.ring) {
    ctx.strokeStyle = pt.c; ctx.globalAlpha = clamp(pt.life / 0.35, 0, 1); ctx.lineWidth = 4;
    const r = pt.ring * (1.2 - pt.life / 0.35 * 0.4);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r * p.s, r * p.s * 0.3, 0, 0, 6.2832); ctx.stroke(); ctx.globalAlpha = 1; return;
  }
  ctx.fillStyle = pt.c; ctx.globalAlpha = clamp(pt.life * 2.5, 0, 1);
  const sz = Math.max(1.5, pt.sz * p.s); ellipse(p.x, p.y - pt.y * p.s, sz * 0.6, sz * 0.6); ctx.globalAlpha = 1;
}
function drawDrop(c) {
  const p = proj(c.x, c.z); if (!p) return;
  const s = p.s, r = Math.max(2.5, s * 0.17), sq = Math.max(0.22, Math.abs(Math.cos(G.t * 7 + c.spin))), y = p.y - c.y * s;
  if (!c.mag) { ctx.fillStyle = 'rgba(0,0,0,.18)'; ellipse(p.x, p.y, r, r * 0.3); }
  ctx.fillStyle = '#b97a0c'; ellipse(p.x, y, r * sq + 1.2, r + 1.2);
  ctx.fillStyle = '#ffd23a'; ellipse(p.x, y, r * sq, r);
  ctx.fillStyle = 'rgba(255,255,255,.65)'; ellipse(p.x - r * 0.3 * sq, y - r * 0.35, r * 0.25 * sq, r * 0.22);
}
function box(x, z, rx, rz, col) {
  const a = proj(x - rx, z - rz), b = proj(x + rx, z - rz), c = proj(x + rx, z + rz), d = proj(x - rx, z + rz);
  if (!a || !b || !c || !d) return;
  ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.stroke();
}

// ---------- frame ----------
function render() {
  camZ = G.z - CAM_BACK;
  ctx.setTransform(view * dpr, 0, 0, view * dpr, 0, 0);
  const { P, R } = curPal();
  fogDist = (R.amb && R.amb.fog) || VIEW;
  ctx.save();
  if (G.shake > 0 && C.screenShake > 0) { const k = Math.min(G.shake, 1.5) * 10; ctx.translate(rnd(-0.5, 0.5) * k, rnd(-0.5, 0.5) * k); }
  drawSky(P, R); drawGround(P);
  const list = [];
  const add = (z, fn, bias) => { const dz = z - camZ; if (dz > -12 && dz < VIEW) list.push([dz + (bias || 0), fn]); };
  const PK = 7, pk0 = Math.floor(camZ / PK);
  for (let k = pk0; k < pk0 + VIEW / PK; k++) for (const sd of [-1, 1]) {
    const hz = hash(k * 2 + (sd > 0 ? 1 : 0)); if (hz < 0.25) continue;
    const z = k * PK + hz * 4, x = sd * (ROAD + 1.3 + hash(k + 17 * sd) * 3.5);
    add(z, () => { const p = proj(x, z); if (p) { ctx.globalAlpha = fogA(p); drawProp(R.prop, p, P, sd); ctx.globalAlpha = 1; } });
  }
  for (const h of G.hazards) add(h.k === 'spikes' || h.k === 'pool' ? h.z0 : h.z, () => drawHazard(h), h.k === 'spikes' || h.k === 'pool' ? 200 : 0);
  for (const g of G.gates) add(g.z, () => drawGate(g));
  for (const b of G.barrels) add(b.z, () => drawBarrel(b));
  for (const e of G.enemies) add(e.z, () => drawEnemy(e));
  if (G.boss) add(G.boss.z, () => drawBoss(G.boss));
  if (G.state !== 'dead') add(G.z, drawPlayer);
  for (const b of G.bullets) add(b.z, () => drawBullet(b));
  for (const p of G.eproj) add(p.z, () => drawEProj(p));
  for (const c of G.drops) add(c.z, () => drawDrop(c), -0.05);
  for (const p of G.parts) add(p.z, () => drawPart(p));
  for (const w of G.waves) add(w.z, () => drawWave(w));
  for (const m of G.marks) add(m.z, () => drawMark(m), 150); // ground decals: draw under things
  for (const sp of G.splats) add(sp.z, () => drawSplat(sp), 160);
  list.sort((a, b) => b[0] - a[0]);
  drawBeams();
  for (const it of list) it[1]();
  for (const f of G.floats) { const p = proj(f.x, f.z); if (!p) continue; ctx.globalAlpha = clamp(f.life / f.max * 2, 0, 1); label(f.text, p.x, p.y - f.y * p.s, Math.max(12, Math.min(28, p.s * 0.35)), f.c); ctx.globalAlpha = 1; }
  if (fogDist < VIEW) { const fy = HORIZON + CAMH * F / fogDist; const g = ctx.createLinearGradient(0, HORIZON - 20, 0, fy + 40); g.addColorStop(0, P.sky2); g.addColorStop(0.7, P.sky2); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = 0.85; ctx.fillStyle = g; ctx.fillRect(-20, HORIZON - 20, W + 40, fy - HORIZON + 60); ctx.globalAlpha = 1; }
  if (G.region.amb && G.region.amb.wind && G.wind.dur > 0) { ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 2; for (let i = 0; i < 14; i++) { const y = HORIZON + hash(i) * (H - HORIZON), x = ((G.t * 900 * Math.sign(G.wind.v) + hash(i + 5) * W) % W + W) % W; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 40 * Math.sign(G.wind.v), y); ctx.stroke(); } }
  ctx.restore();
  if (G.flash > 0) { ctx.fillStyle = 'rgba(255,40,40,' + (G.flash * 0.9) + ')'; ctx.fillRect(0, 0, W, H); }
  drawHud(R);
}

// ---------- HUD pieces: tape strips, torn stickers and spray-paint bars ----------
function tape(x, y, w, h, col) {
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y);
  for (let i = 0; i <= 6; i++) ctx.lineTo(x + w + (i % 2 ? 3 : -2), y + h * i / 6);
  for (let i = 6; i >= 0; i--) ctx.lineTo(x + (i % 2 ? -3 : 2), y + h * i / 6);
  ctx.closePath(); ctx.fill();
}
function sticker(cx, cy, w, h, rot, col) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; rrect(-w / 2 + 3, -h / 2 + 4, w, h, 5);
  ctx.fillStyle = '#f4ead6'; rrect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 6);
  ctx.fillStyle = col; rrect(-w / 2, -h / 2, w, h, 4);
  ctx.fillStyle = shade(col, 0.7); tri(w / 2 - 10, -h / 2, w / 2, -h / 2, w / 2, -h / 2 + 10);
  ctx.restore();
}
// a bar of sprayed paint with a few drips hanging off the painted part
function spray(x, y, w, h, col, seed) {
  if (w <= 0.5) return;
  ctx.fillStyle = col; rrect(x, y, w, h, h / 2);
  for (let i = 0; i < 4; i++) {
    const dx = x + 8 + hash(seed + i) * Math.max(0, w - 16), len = 3 + hash(seed + i + 7) * 7;
    rrect(dx - 1.5, y + h - 2, 3, len, 1.5);
  }
}
function skull(x, y, r) {
  ink = 1.5; ctx.fillStyle = '#f4ead6'; ellipse(x, y - r * 0.1, r, r * 0.9); rrect(x - r * 0.55, y + r * 0.4, r * 1.1, r * 0.55, r * 0.15); ink = 0;
  ctx.fillStyle = '#241a2a'; ellipse(x - r * 0.38, y, r * 0.26, r * 0.3); ellipse(x + r * 0.38, y, r * 0.26, r * 0.3);
}
function coinIcon(x, y, r) { ink = 1.5; ctx.fillStyle = '#b97a0c'; ellipse(x, y, r + 1.5, r + 1.5); ink = 0; ctx.fillStyle = '#ffd23a'; ellipse(x, y, r, r); ctx.fillStyle = 'rgba(255,255,255,.6)'; ellipse(x - r * 0.3, y - r * 0.35, r * 0.28, r * 0.22); }
const BAR_W = W - 100, HP_X = 80;
function heart(x, y, r) {
  ctx.fillStyle = '#ff2b8a'; ink = 1.5; ctx.beginPath(); ctx.moveTo(x, y + r);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.1, x - r * 0.8, y - r * 1.3, x, y - r * 0.45);
  ctx.bezierCurveTo(x + r * 0.8, y - r * 1.3, x + r * 1.6, y - r * 0.1, x, y + r); ctx.fill(); outline(); ink = 0;
}
const CHIP_COLS = ['#d6402f', '#e8731c', '#5f9a32', '#2f6fc0'], CHIP_ROT = [-0.04, 0.03, -0.025, 0.035];

function drawHud(R) {
  const s = G.s || stats();
  // region progress: a strip of tape that fills with paint; mini-boss dot at 50%, skull at the boss
  const f = clamp((G.z - G.regStart) / C.regionLength, 0, 1);
  tape(20, 11, W - 40, 18, 'rgba(244,234,214,.9)');
  spray(24, 15, Math.max(10, (W - 48) * f), 10, '#f07a1e', 3);
  for (let i = G.swarmI; i < G.swarmZs.length; i++) {
    const hx = 20 + (W - 40) * clamp((G.swarmZs[i] - G.regStart) / C.regionLength, 0, 1);
    ctx.strokeStyle = '#ff2bb0'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx - 5, 14); ctx.lineTo(hx + 5, 26); ctx.moveTo(hx + 5, 14); ctx.lineTo(hx - 5, 26); ctx.stroke();
  }
  ink = 1.5; ctx.fillStyle = G.miniDone ? '#6a6070' : '#ffd23a'; ellipse(20 + (W - 40) * 0.5, 20, 6, 6); ink = 0;
  skull(W - 24, 19, 9);
  label((G.n % NREG + 1) + '. ' + G.region.name.toUpperCase() + (loopOf(G.n) ? '  (LOOP ' + (loopOf(G.n) + 1) + ')' : ''), W / 2, 43, 15, '#fff', STENCIL);
  // hero portrait (when there is one), then the HP bar: sprayed pink with a heart
  const pt = spr('hud:portrait'), hx = pt ? HP_X : 17, hw = 190 - (pt ? 20 : 0), hpF = clamp(G.hp / G.maxHp, 0, 1);
  if (pt) {
    const hurt = G.inv > 0 && Math.floor(G.t * 20) % 2;
    ctx.fillStyle = '#ff2bb0'; ink = 2; rrect(12, 40, 60, 60, 12); ink = 0;
    ctx.save(); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(15, 43, 54, 54, 10) : ctx.rect(15, 43, 54, 54); ctx.clip();
    ctx.drawImage(pt.im, 15, 43, 54, 54);
    if (hurt) { ctx.fillStyle = 'rgba(255,40,40,.45)'; ctx.fillRect(15, 43, 54, 54); }
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(20,14,26,.6)'; rrect(hx, 52, hw + 30, 24, 12);
  spray(hx + 27, 54, hw * hpF, 20, hpF > 0.3 ? '#ff2b8a' : '#ff2020', 11);
  heart(hx + 14, 64, 9);
  label(Math.max(0, Math.ceil(G.hp)) + ' / ' + G.maxHp, hx + 27 + hw / 2, 64, 14, '#fff');
  for (let i = 0; i < G.shields; i++) { ink = 1.5; ctx.fillStyle = '#7cc4ff'; ellipse(hx + hw + 46 + i * 18, 64, 7, 8); ink = 0; }
  const bx = hx + 3, bw = BAR_W - (bx - 20);
  // coins (right edge leaves room for the HTML pause button)
  const cs = 20 + G.coinPulse * 30, ct = fmt(S.coins), cr = W - 72;
  ctx.font = '20px ' + MARKER; const tw = ctx.measureText(ct).width;
  ctx.fillStyle = 'rgba(20,14,26,.6)'; rrect(cr - tw - 40, 51, tw + 48, 26, 13);
  coinIcon(cr - tw - 24, 64, 9);
  label(ct, cr - 6 - tw / 2, 64, cs, G.coinPulse > 0 ? '#fff3a0' : '#ffd23a');
  // stat chips: torn stickers
  const chips = [s.w.name.toUpperCase() + (G.dual ? ' ×' + (G.dual + 1) : ''), 'DMG ' + fmt(s.dmg), fmt(s.rate) + '/s', 'x' + s.streams + (s.pierce ? '  P' + s.pierce : '')];
  chips.forEach((c, i) => {
    const w = (W - 28) / 4 - 12, cx = 14 + i * ((W - 28) / 4) + w / 2 + 3;
    sticker(cx, H - 32, w, 30, CHIP_ROT[i], CHIP_COLS[i]);
    label(c, cx, H - 32, 15, '#fff');
  });
  // boss bar
  const b = G.boss;
  if (b && (b.active || b.z - G.z < 40)) {
    ctx.fillStyle = 'rgba(20,14,26,.7)'; rrect(bx - 3, 84, bw + 6, 24, 12);
    spray(bx, 86, bw * clamp(b.hp / b.maxHp, 0, 1), 20, b.mini ? '#ff9a2a' : '#e53935', 21);
    label(b.d.n.toUpperCase() + '  ' + fmt(Math.ceil(b.hp)), bx + bw / 2, 96, 14, b.shieldT > 0 ? '#9fe8ff' : '#fff', STENCIL);
  }
  // horde bar
  const sw = G.swarm;
  if (sw && !b) {
    ctx.fillStyle = 'rgba(20,14,26,.7)'; rrect(bx - 3, 84, bw + 6, 24, 12);
    spray(bx, 86, bw * sw.left / sw.n, 20, '#ff2bb0', 31);
    label('HORDE  ' + sw.left + ' / ' + sw.n + ' LEFT', bx + bw / 2, 96, 14, '#fff', STENCIL);
  }
  // wind warning
  if (G.region.amb && G.region.amb.wind && G.phase === 'run' && G.wind.dur <= 0 && G.wind.t < 1.2 && Math.floor(G.t * 6) % 2) label(G.wind.nv > 0 ? 'GUST  ▶▶' : '◀◀  GUST', W / 2, 130, 22, '#ffffff', STENCIL);
  // banners
  const bn = G.banners[0];
  if (bn) { ctx.globalAlpha = clamp(bn.t * 2, 0, 1); label(bn.title, W / 2, 290, 42, bn.c || '#fff', STENCIL); label(bn.sub, W / 2, 334, 18, '#fff'); ctx.globalAlpha = 1; }
  if (C.godMode) label('GOD MODE', W / 2, 150, 13, '#7fff7f');
  if (C.bot) label('BOT', 40, 100, 13, '#7fe0ff');
  if (C.showDebug) {
    const dps = G.dmgLog.reduce((a, d) => a + d[1], 0) / 3;
    const lines = ['FPS ' + Math.round(fps), 'DPS ' + fmt(dps), 'bullets ' + G.bullets.length, 'enemies ' + G.enemies.length, 'haz ' + G.hazards.length, 'coins ' + G.drops.length, 'enemy ×' + G.adapt.toFixed(2), 'z ' + Math.round(G.z - G.regStart) + '/' + C.regionLength, 'run ' + G.t.toFixed(0) + 's'];
    ctx.fillStyle = 'rgba(0,0,0,.45)'; rrect(10, H - 70 - lines.length * 15, 120, lines.length * 15 + 10, 6);
    ctx.font = '12px ui-monospace, Consolas, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = '#cfe';
    lines.forEach((l, i) => ctx.fillText(l, 18, H - 65 - lines.length * 15 + i * 15));
  }
}
