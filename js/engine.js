// ============================================================
//  ENGINE — world simulation (no drawing, no DOM).
//  World: x across the road (-ROAD..ROAD), z = distance along one endless road.
// ============================================================
const W = 540, HORIZON = 250, F = 520, CAM_BACK = 6, ROAD = 3, VIEW = 85;
let H = 960, CAMH = 6.6;
const PPU = F / CAM_BACK, PLAYER_R = 0.32, BARREL_R = 0.55;
const GEY_PER = 2.6, GEY_WARN = 0.7, GEY_ON = 0.9;
let C = null, S = null, G = null;      // config, save, game — assigned in ui.js
const hooks = { onDeath: null };
const SwarmLog = { tries: {}, wins: {} };   // horde attempts / clears per region (read by the balance sim)
const DUAL_NAMES = ['', 'DUAL', 'TRIPLE', 'QUAD', 'PENTA', 'HEXA', 'HEPTA'];

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a, b) => a + Math.random() * (b - a);
function pickW(ws) {
  const sum = ws.reduce((a, b) => a + Math.max(0, b), 0); if (sum <= 0) return 0;
  let r = Math.random() * sum; for (let i = 0; i < ws.length; i++) { r -= Math.max(0, ws[i]); if (r < 0) return i; } return ws.length - 1;
}
const NREG = REGIONS.length;
const regionOf = n => REGIONS[n % NREG];
const loopOf = n => Math.floor(n / NREG);
const lvl = k => Math.min(S.up[k] || 0, UPG[k].max);
const metaEff = k => UPG[k].eff(lvl(k));
// G.adapt = enemy scaling to the run power you carried into this region (see enterRegion)
const hpScale = (n, prog) => C.enemyHpBase * C.hpGrowth ** n * (regionOf(n).hpMul || 1) * (1 + C.intraRamp * prog) * ((G && G.adapt) || 1);
const dmgScale = n => 1 + Math.floor(n / C.enemyDmgStep);
const coinScale = n => C.coinMult * C.coinGrowth ** n * metaEff('coin');
const weaponCap = n => Math.min(WEAPONS.length - 1, n + 1);
const upCost = (u, l) => Math.round(u.base * (u.growth || C.costGrowth) ** l);
const prog = () => clamp((G.z - G.regStart) / C.regionLength, 0, 1);
const maxHp = () => C.baseHp + metaEff('hp');

const dualName = () => (G.dual ? DUAL_NAMES[Math.min(G.dual, DUAL_NAMES.length - 1)] + ' ' : '') + WEAPONS[G.weapon].name.toUpperCase();
function stats() {
  const w = WEAPONS[G.weapon], b = G.bonus;
  return {
    w,
    dmg: C.baseDamage * w.dmg * metaEff('dmg') * Math.max(0.5, 1 + b.dmg / 100) * (1 + C.dualDmg) ** G.dual,
    rate: clamp(w.rate * metaEff('rate') * Math.max(0.5, 1 + b.rate / 100) * (1 + C.dualRate) ** G.dual, 0.5, C.maxFireRate),
    range: Math.max(8, C.baseRange * metaEff('range') + b.range),
    streams: clamp(w.pellets + b.multi, 1, C.maxStreams),
    pierce: clamp(w.pierce + b.pierce, 0, C.maxPierce),
    crit: metaEff('crit')
  };
}
// Rough firepower from in-run pickups (gate bonuses + dual wield) relative to none, same gun.
function dpsProxy(w, b, dual) {
  const dm = Math.max(0.5, 1 + b.dmg / 100) * (1 + C.dualDmg) ** dual;
  const rt = Math.min(C.maxFireRate, w.rate * metaEff('rate') * Math.max(0.5, 1 + b.rate / 100) * (1 + C.dualRate) ** dual);
  return dm * rt * clamp(w.pellets + b.multi, 1, C.maxStreams) * (1 + 0.35 * clamp(w.pierce + b.pierce, 0, C.maxPierce));
}
const NO_BONUS = { dmg: 0, rate: 0, range: 0, multi: 0, pierce: 0 };
function runPower() { const w = WEAPONS[G.weapon]; return dpsProxy(w, G.bonus, G.dual) / dpsProxy(w, NO_BONUS, 0); }

// ---------- run / region lifecycle ----------
function newRun(n) {
  const snap = n > 0 ? S.snaps[n] : null;
  G = {
    state: 'play', phase: 'run', t: 0, z: 0, px: 0, tx: 0, n, region: null, hp: 0, maxHp: 0, weapon: 0,
    bonus: { dmg: 0, rate: 0, range: 0, multi: 0, pierce: 0 }, shields: 0, fireAcc: 0, inv: 0,
    bullets: [], enemies: [], barrels: [], gates: [], hazards: [], eproj: [], marks: [], waves: [], beams: [], parts: [], floats: [],
    sched: [], si: 0, boss: null, regStart: 0, regEnd: 0, miniZ: 0, miniDone: false, banners: [], shake: 0, flash: 0,
    dmgLog: [], runCoins: 0, runKills: 0, slow: 0, slip: 0, wind: { t: 4, dur: 0, v: 0, nv: 1 }, rainT: 2,
    palFrom: null, idc: 1, startN: n, runV: 0, s: null, deadT: 0,
    drops: [], coinPulse: 0, dual: 0, adapt: 1, swarmZs: [], swarmI: 0, swarm: null, fireSide: 0, splats: []
  };
  G.maxHp = maxHp(); G.hp = G.maxHp;
  if (snap) { Object.assign(G.bonus, snap.bonus); G.weapon = snap.weapon; G.shields = snap.shields || 0; G.dual = snap.dual || 0; }
  G.weapon = Math.min(weaponCap(n), Math.max(G.weapon, lvl('armory')));
  G.shields = Math.max(G.shields, lvl('shield'));
  G.s = stats();
  enterRegion(n, 0, true);
  S.stats.runs++;
}

function enterRegion(n, z0, first) {
  if (!first) {
    G.palFrom = { pal: G.region.pal, R: G.region, z: z0 };
    const b = G.bonus, k = C.carryOver; // default 1: everything you picked up this run is kept
    if (k < 1) {
      b.dmg = Math.round(b.dmg * k); b.rate = Math.round(b.rate * k); b.range = Math.round(b.range * k);
      b.multi = Math.floor(b.multi * k); b.pierce = Math.floor(b.pierce * k);
    }
  }
  const R = regionOf(n), L = loopOf(n);
  G.n = n; G.region = R; G.regStart = z0; G.regEnd = z0 + C.regionLength; G.miniZ = z0 + C.regionLength * 0.5; G.miniDone = false;
  G.weapon = Math.min(G.weapon, weaponCap(n));
  // Enemies catch up with the firepower you carried in, so a long run stays balanced
  // (you keep up to runFree× of carried power as a head start; enemies scale with the rest)
  G.adapt = Math.max(1, runPower() / C.runFree) ** C.runAdapt;
  G.banners.push({ t: 3, title: 'REGION ' + (n % NREG + 1) + (L ? '  ·  LOOP ' + (L + 1) : ''), sub: R.name.toUpperCase() + (G.adapt > 1.05 ? '  ·  ENEMIES ×' + G.adapt.toFixed(1) : ''), c: R.pal.curbA });
  buildRegion(n, z0);
  if (n > S.maxRegion) S.maxRegion = n;
  S.snaps[n] = { weapon: G.weapon, bonus: { ...G.bonus }, shields: G.shields, dual: G.dual };
  saveGame();
}

function sched(z, fn) { G.sched.push([z, fn]); }
function buildRegion(n, z0) {
  G.sched = []; G.si = 0;
  const L = C.regionLength, kinds = ['gate', 'barrels', 'horde', 'hazard', 'mixed', 'elite'];
  const ws = [C.wGate, C.wBarrels, C.wHorde, C.wHazard, C.wMixed, C.wElite];
  const midA = G.miniZ - 28, midB = G.miniZ + 14;
  // horde stat checks: alternate between the first and second half, never near the mini-boss or boss
  const wins = [[0.18, 0.4], [0.6, 0.88]], sz = [];
  for (let i = 0; i < C.swarmsPerRegion; i++) { const w = wins[i % 2]; sz.push(z0 + L * rnd(w[0], w[1])); }
  sz.sort((a, b) => a - b);
  for (let i = 1; i < sz.length; i++) sz[i] = Math.max(sz[i], sz[i - 1] + 120);
  G.swarmZs = sz.filter(z => z < z0 + L - 90 && Math.abs(z - G.miniZ) > 70); G.swarmI = 0; G.swarm = null;
  const blocked = z => G.swarmZs.find(s => z > s - 40 && z < s + 18);
  let z = z0 + C.startSafeZone, last = '', first = true;
  while (z < z0 + L - 40) {
    if (z > midA && z < midB) { z = midB; continue; }
    const bs = blocked(z); if (bs !== undefined) { z = bs + 18; continue; }
    const p = (z - z0) / L, zz = z;
    let k = first ? 'gate' : kinds[pickW(ws)];
    if (k === last && k !== 'horde') k = 'horde';
    if (k === 'gate') sched(zz, () => addGate(zz));
    else if (k === 'barrels') sched(zz, () => addBarrels(zz, p));
    else if (k === 'horde') sched(zz, () => addHorde(zz, p, 1));
    else if (k === 'hazard') sched(zz, () => addHazard(zz, p));
    else if (k === 'mixed') { sched(zz, () => addHazard(zz, p)); sched(zz + 10, () => addHorde(zz + 10, p, 0.6)); }
    else sched(zz, () => addElite(zz, p));
    last = k; first = false;
    z += C.segmentSpacing * rnd(0.8, 1.3) * (k === 'mixed' ? 1.5 : 1);
  }
  G.sched.sort((a, b) => a[0] - b[0]);
}

// ---------- spawners ----------
function rollSide(bad) {
  const keys = Object.keys(GATES), t = keys[pickW(keys.map(k => GATES[k].w))], d = GATES[t];
  const v = Math.round(rnd(d.min, d.max));
  return { type: t, value: bad ? -v : v, flash: 0 };
}
function addGate(z) {
  let bl = Math.random() < C.gateBadChance, br = Math.random() < C.gateBadChance;
  if (bl && br && C.gateBadChance < 1) { if (Math.random() < 0.5) bl = false; else br = false; }
  G.gates.push({ z, sides: [rollSide(bl), rollSide(br)], used: false, fade: 1 });
}
function addBarrels(z, p) {
  const n = 1 + (Math.random() * 3 | 0), xs = n === 1 ? [rnd(-1.8, 1.8)] : n === 2 ? [-1.5, 1.5] : [-2, 0, 2];
  const canUp = G.weapon < weaponCap(G.n), canDual = G.dual < C.maxDual;
  for (const x of xs) {
    const reward = ['weapon', 'coins', 'explode', 'heal', 'shield'][pickW([canUp || canDual ? C.wBarrelWeapon : 0, C.wBarrelCoins, C.wBarrelExplode, C.wBarrelHeal, C.wBarrelShield])];
    const hp = C.barrelHp * hpScale(G.n, p) * (reward === 'weapon' ? 2.5 : 1);
    // a gun barrel holds either the next tier or the gun you hold now (which dual-wields it)
    const gun = reward !== 'weapon' ? -1 : canUp && (!canDual || Math.random() < C.weaponUpChance) ? G.weapon + 1 : G.weapon;
    G.barrels.push({ x, z, hp, maxHp: hp, reward, gun, hit: 0 });
  }
}
function spawnable(R) { return Object.keys(R.enemies).filter(k => (R.enemies[k].w || 0) > 0); }
function addHorde(z, p, mult) {
  const R = G.region, keys = spawnable(R), ws = keys.map(k => R.enemies[k].w);
  const n = Math.max(1, Math.round(C.hordeBase * mult * (1 + C.hordePerRegion * G.n) * (1 + C.hordeGrowth * p)));
  const cx = rnd(-1.2, 1.2), rows = 3 + Math.floor(n / 8);
  for (let i = 0; i < n; i++) addEnemy(keys[pickW(ws)], cx + rnd(-1, 1) * C.hordeWidth, z + (i % rows) * 1.3 + rnd(0, 1.5), p);
}
function addElite(z, p) {
  const R = G.region, keys = spawnable(R).sort((a, b) => R.enemies[b].hp - R.enemies[a].hp);
  const n = Math.random() < 0.4 ? 2 : 1;
  for (let i = 0; i < n; i++) addEnemy(keys[0], n === 1 ? rnd(-1, 1) : (i ? 1.4 : -1.4), z, p, { hpMul: 3, big: 1.3, elite: true, coinMul: 5 });
  addHorde(z + 4, p, 0.4);
}
function addEnemy(key, x, z, p, o) {
  const d = G.region.enemies[key]; if (!d) return null;
  o = o || {};
  const hs = hpScale(G.n, p) * (o.hpMul || 1), big = o.big || 1;
  const e = {
    id: G.idc++, key, d, x: clamp(x, -ROAD + 0.35, ROAD - 0.35), z, hp: d.hp * hs, maxHp: d.hp * hs,
    r: o.r || (d.r || 0.34) * big, h: (d.h || 1.4) * big, sp: (d.sp || 1) * rnd(0.85, 1.15), active: !!o.active,
    hit: 0, ph: Math.random() * 6, t: 0, y: 0, vy: 0, st: rnd(0.5, 2), armor: (d.ar || 0) * hs * C.armorScale,
    elite: !!o.elite, swarm: !!o.swarm, coins: o.coins || (d.co || 1) * (o.coinMul || 1), shots: 0, cd: (d.si || 2) * rnd(0.4, 1), fuse: 0
  };
  G.enemies.push(e); return e;
}
// Horde stat check: a screen-wide block of small minions. The road stops until every one is gone;
// each minion that reaches you costs HP. Minion HP follows the region scale, so it tests the
// upgrades (permanent + picked up this run) you bring into it.
function spawnSwarm(z) {
  const R = G.region, keys = spawnable(R).sort((a, b) => R.enemies[a].hp - R.enemies[b].hp), key = keys[0], d = R.enemies[key];
  // early hordes are smaller (a pistol can't cover a full screen); later ones are bigger and tougher per minion
  const k = G.n % NREG + loopOf(G.n) * 4;
  const p = clamp((z - G.regStart) / C.regionLength, 0, 1), n = Math.max(1, Math.round(C.swarmCount * (1 + C.swarmCountGrowth * k)));
  const hpMul = C.swarmHp * (1 + C.swarmHpGrowth * k) * (R.hordeMul || 1) / d.hp;   // hordeMul: per-region calibration (regions.js)
  const cols = 12, dx = (2 * ROAD - 0.5) / (cols - 1);
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    addEnemy(key, -ROAD + 0.25 + c * dx + rnd(-0.06, 0.06) + (r % 2) * dx * 0.5, z + C.swarmDist + r * 0.62 + rnd(-0.08, 0.08), p,
      { hpMul, big: 0.6, r: 0.2, swarm: true, coins: 1, active: true });
  }
  G.swarm = { z, n, left: n, started: false };
  sfx('hordeIn');
  G.banners.push({ t: 2.6, title: 'HORDE INCOMING', sub: 'Wipe out all ' + n + ' — each one that reaches you hurts', c: '#ff9a3a' });
}
function swarmCleared() {
  G.swarm = null; G.swarmI++; G.phase = 'run';
  SwarmLog.wins[G.n] = (SwarmLog.wins[G.n] || 0) + 1;
  const c = coinValue(C.swarmCoins); dropCoins(G.px, G.z + 5, c, 16, true);
  sfx('hordeClear');
  G.banners.push({ t: 2, title: 'HORDE CLEARED', sub: '+' + fmt(c) + ' coins', c: '#7fff9a' });
}
function breach(e) {
  e.hp = 0; burst(e.x, e.z, 0.5, e.d.c, 5);
  if (C.godMode || G.state !== 'play') return;
  if (Math.random() < metaEff('dodge')) return;
  if (G.shields > 0) { G.shields--; ring(G.px, G.z, 1, '#7cc4ff'); sfx('shieldBreak'); return; }
  sfx('breach');
  G.hp -= dmgScale(G.n) * C.swarmBreachDmg; G.flash = 0.18; G.shake += 0.15 * C.screenShake;
  if (G.hp <= 0) die();
}
function addHazard(z, p) {
  const R = G.region, d = R.hazards[pickW(R.hazards.map(h => h.w))], hs = hpScale(G.n, p);
  const push = h => G.hazards.push(Object.assign({ k: d.k, d, z, dead: false }, h));
  switch (d.k) {
    case 'spikes': { const w = rnd(1.6, 3.2), x0 = rnd(-ROAD, ROAD - w); push({ x0, x1: x0 + w, z0: z, z1: z + rnd(1.5, 3) }); break; }
    case 'pool': { const w = rnd(2, 4), x0 = rnd(-ROAD, ROAD - w); push({ x0, x1: x0 + w, z0: z, z1: z + rnd(4, 9), tick: 0 }); break; }
    case 'wall': { const gw = 1.9; push({ gx: rnd(-ROAD + gw / 2, ROAD - gw / 2), gw, passed: false }); break; }
    case 'roller': {
      const lanes = [-2, 0, 2].sort(() => Math.random() - 0.5), n = 1 + (Math.random() * 3 | 0);
      for (let i = 0; i < n; i++) push({ z: z + i * 5, x: lanes[i] + rnd(-0.4, 0.4), r: 0.6, hp: 3 * hs, maxHp: 3 * hs, v: d.v || 8, active: false, rot: 0, hit: 0 });
      break;
    }
    case 'mine': { const n = 3 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) push({ z: z + rnd(0, 9), x: rnd(-ROAD + 0.4, ROAD - 0.4), fuse: 0 }); break; }
    case 'laser': push({ side: Math.random() < 0.5 ? 0 : 1, per: rnd(1.3, 2.1), t: rnd(0, 1), passed: false }); break;
    case 'turret': push({ x: Math.random() < 0.5 ? -ROAD - 0.5 : ROAD + 0.5, hp: 4 * hs, maxHp: 4 * hs, cd: 1, hit: 0 }); break;
    case 'geyser': { const n = 2 + (Math.random() * 2 | 0); for (let i = 0; i < n; i++) push({ z: z + i * 3.5, x: rnd(-ROAD + 0.6, ROAD - 0.6), t: rnd(0, GEY_PER) }); break; }
  }
}
function spawnBoss(mini, z) {
  const d = mini ? G.region.mini : G.region.boss;
  const hp = d.hp * hpScale(G.n, mini ? 0.5 : 1) * (mini ? C.miniHpMult : C.bossHpMult);
  G.boss = {
    d, mini, x: 0, z, hp, maxHp: hp, r: d.r || 1.2, h: d.h || 3.4, t: 0, gcd: 1.5, atk: d.atk.slice(),
    cds: d.atk.map(a => a[1] * rnd(0.3, 0.7)), p2: false, cdMul: 1, shieldT: 0, chg: null, burst: null, rain: null, hit: 0,
    hold: d.hold || 10, active: false
  };
}

// ---------- combat ----------
function eproj(x, z, vx, vz, dmg, c) { G.eproj.push({ x, z, vx, vz, dmg, c: c || '#ff7a1a', life: 6 }); }
function shootAt(x, z, speed, dmg, c, spreadAng) {
  const a = Math.atan2(G.px - x, G.z - z) + (spreadAng || 0);
  eproj(x, z, Math.sin(a) * speed, Math.cos(a) * speed, dmg, c);
  sfx('eshot', { x });
}
// ---------- coins: always whole numbers, dropped in the world, magnetised to the player ----------
function addCoins(v) { v = Math.round(v); if (v <= 0) return; S.coins += v; G.runCoins += v; S.stats.coins += v; }
// whole-coin value of a drop: never below 1, fractional part rounded up by chance so the average is exact
function coinValue(base) { const v = base * coinScale(G.n), f = Math.floor(v); return Math.max(1, f + (Math.random() < v - f ? 1 : 0)); }
function dropCoins(x, z, value, maxPieces, fly) {
  value = Math.max(1, Math.round(value));
  const n = Math.min(value, maxPieces || 3), each = Math.floor(value / n); let rem = value - each * n;
  for (let i = 0; i < n; i++) {
    const v = each + (rem-- > 0 ? 1 : 0);
    if (G.drops.length > 450) { addCoins(v); continue; }
    G.drops.push({ x, z, y: 0.6, vx: rnd(-2.4, 2.4), vz: rnd(-0.5, 3), vy: rnd(4, 7.5), v, t: 0, mag: false, fly: !!fly, sp: 0, spin: Math.random() * 6 });
  }
}
function updDrops(dt) {
  const r2 = C.coinMagnet * C.coinMagnet; let n = 0;
  for (const c of G.drops) {
    c.t += dt;
    if (!c.mag) {
      c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; c.vy -= 18 * dt;
      const fr = Math.max(0, 1 - 2.5 * dt); c.vx *= fr; c.vz *= fr;
      if (c.y < 0.15) { c.y = 0.15; c.vy = c.vy < -1.5 ? -c.vy * 0.4 : 0; }
      c.x = clamp(c.x, -ROAD - 0.5, ROAD + 0.5);
      const dx = G.px - c.x, dz = G.z - c.z;
      if (c.t > 0.3 && (c.fly || dx * dx + dz * dz < r2 || dz > 1.5)) { c.mag = true; c.sp = 5 + G.runV; }
    } else {
      c.sp += 60 * dt;
      const dx = G.px - c.x, dz = G.z + 0.2 - c.z, d = Math.hypot(dx, dz), step = c.sp * dt;
      if (d <= step + 0.35) {
        addCoins(c.v); G.coinPulse = 0.2; sfx('coin');
        if (G.parts.length < 420) part(G.px + rnd(-0.2, 0.2), G.z + 0.2, 1.1, rnd(-1, 1), rnd(-0.5, 1), 3, '#ffe066', 0.08);
        continue;
      }
      c.x += dx / d * step; c.z += dz / d * step; c.y += (1 - c.y) * Math.min(1, 6 * dt);
    }
    G.drops[n++] = c;
  }
  G.drops.length = n;
}
function logDmg(d) { G.dmgLog.push([G.t, d]); }
function rollCrit(d) { return Math.random() < G.s.crit ? d * C.critMult : d; }

function damageEnemy(e, d) {
  const eff = Math.max(d * 0.2, d - e.armor);
  logDmg(Math.min(eff, e.hp)); e.hp -= eff; e.hit = 0.07;
  if (C.damageNumbers) floatText(e.x, e.z, fmt(eff), d > G.s.dmg * 1.01 ? '#ffd23a' : '#fff', 0.5, e.h);
  if (e.hp <= 0) killEnemy(e); else sfx('hit');
}
function killEnemy(e) {
  e.hp = 0; G.runKills++; S.stats.kills++;
  sfx('kill', e);
  dropCoins(e.x, e.z, coinValue(e.coins), e.elite ? 6 : e.swarm ? 1 : 3);
  burst(e.x, e.z, 0.6, e.d.c, e.elite ? 18 : e.swarm ? 4 : 8);
  splat(e.x, e.z, e.d.c, e.r * (e.swarm ? 1.3 : 1.8));
  if (e.elite) G.shake += 0.2 * C.screenShake;
  if (e.d.b === 'boom') enemyBoom(e);
  if (e.d.sk) for (let i = 0; i < (e.d.sn || 2); i++) addEnemy(e.d.sk, e.x + rnd(-0.6, 0.6), e.z + rnd(-0.3, 0.6), prog(), { active: true });
}
function enemyBoom(e) {
  e.hp = 0;
  ring(e.x, e.z, 1.8, '#ffb02e'); burst(e.x, e.z, 0.5, '#ff7a2a', 14); sfx('boom', 0.8);
  if (Math.abs(e.z - G.z) < 1.8 && Math.abs(e.x - G.px) < 1.8) hurt(dmgScale(G.n));
  for (const o of G.enemies) if (o !== e && o.hp > 0 && (o.x - e.x) ** 2 + (o.z - e.z) ** 2 < 3.2) damageEnemy(o, e.maxHp * 2);
}
function damageBarrel(br, d) {
  logDmg(Math.min(d, br.hp)); br.hp -= d; br.hit = 0.07;
  if (br.hp > 0) { sfx('hit'); return; }
  burst(br.x, br.z, 0.6, '#c8a060', 14); sfx('barrel', br);
  switch (br.reward) {
    case 'weapon': {
      const gun = br.gun;
      if (gun > G.weapon && gun <= weaponCap(G.n)) { G.weapon = gun; sfx('gun'); floatText(br.x, br.z, dualName() + '!', '#ffcf3a', 1.4, 1.6); }
      else if (gun === G.weapon && G.dual < C.maxDual) { G.dual++; sfx('dual'); G.shake += 0.15 * C.screenShake; ring(G.px, G.z, 1.2, '#ffcf3a'); floatText(br.x, br.z, dualName() + '!', '#ffcf3a', 1.6, 1.6); }
      else { const c = coinValue(15); dropCoins(br.x, br.z, c, 8); floatText(br.x, br.z, '+' + fmt(c) + ' COINS', '#ffd23a', 1.2, 1.6); }
      break;
    }
    case 'coins': { const c = coinValue(15); dropCoins(br.x, br.z, c, 8); floatText(br.x, br.z, '+' + fmt(c) + ' COINS', '#ffd23a', 1.2, 1.6); break; }
    case 'heal': { sfx('heal'); const h = Math.max(2, Math.round(G.maxHp * 0.25)); G.hp = Math.min(G.maxHp, G.hp + h); floatText(br.x, br.z, '+' + h + ' HP', '#6fe08a', 1.2, 1.6); break; }
    case 'shield': sfx('shieldUp'); G.shields = Math.min(5, G.shields + 1); floatText(br.x, br.z, '+1 SHIELD', '#7cc4ff', 1.2, 1.6); break;
    default: explode(br.x, br.z);
  }
}
function explode(x, z) {
  G.shake += 0.5 * C.screenShake; ring(x, z, C.explodeRadius, '#ffcc55'); sfx('boom', { x, s: 1.4 });
  for (let i = 0; i < 24; i++) { const a = Math.random() * 6.28, v = 2 + Math.random() * 6; part(x, z, 0.5, Math.cos(a) * v, Math.sin(a) * v, 3 + Math.random() * 5, i % 2 ? '#ffb02e' : '#ff4b2b', 0.18); }
  const r2 = C.explodeRadius ** 2, dmg = C.explodeDmg * hpScale(G.n, prog());
  for (const e of G.enemies) if (e.hp > 0 && (e.x - x) ** 2 + (e.z - z) ** 2 < r2) damageEnemy(e, dmg);
  for (const b of G.barrels) if (b.hp > 0 && (b.x - x) ** 2 + (b.z - z) ** 2 < r2) damageBarrel(b, dmg);
  for (const h of G.hazards) if (h.k === 'roller' && h.hp > 0 && (h.x - x) ** 2 + (h.z - z) ** 2 < r2) { h.hp = 0; burst(h.x, h.z, 0.6, h.d.c, 10); }
  const b = G.boss; if (b && b.active && b.shieldT <= 0 && (b.x - x) ** 2 + (b.z - z) ** 2 < r2 + 2) damageBoss(dmg);
}
function mineBoom(h) {
  h.dead = true; ring(h.x, h.z, 1.5, h.d.c); burst(h.x, h.z, 0.4, h.d.c, 12); sfx('boom', 0.9); G.shake += 0.2 * C.screenShake;
  if (Math.abs(h.z - G.z) < 1.5 && Math.abs(h.x - G.px) < 1.5) hurt(dmgScale(G.n));
  for (const e of G.enemies) if (e.hp > 0 && (e.x - h.x) ** 2 + (e.z - h.z) ** 2 < 2.5) damageEnemy(e, e.maxHp);
}
function damageBoss(d) {
  const b = G.boss; logDmg(Math.min(d, b.hp)); b.hp -= d; b.hit = 0.06; sfx('bhit');
  if (C.damageNumbers) floatText(b.x + rnd(-0.6, 0.6), b.z, fmt(d), '#fff', 0.5, b.h);
  if (b.hp <= 0) bossDown();
}
function bossDown() {
  const b = G.boss; G.boss = null;
  G.shake += 1.2 * C.screenShake; sfx('bossDown', b.mini);
  for (let i = 0; i < 4; i++) burst(b.x + rnd(-1, 1), b.z, 1 + Math.random() * 2, i % 2 ? b.d.c : '#ffb02e', 20);
  splat(b.x, b.z, b.d.c, b.r * 1.6);
  G.eproj = []; G.marks = []; G.waves = []; G.beams = [];
  const c = coinValue(b.mini ? C.miniCoins : C.bossCoins); dropCoins(b.x, b.z - 1, c, b.mini ? 12 : 24, true);
  G.phase = 'run';
  if (b.mini) { G.miniDone = true; G.banners.push({ t: 2, title: b.d.n.toUpperCase() + ' DOWN', sub: '+' + fmt(c) + ' coins', c: '#ffd23a' }); }
  else {
    S.stats.bosses++;
    G.hp = Math.min(G.maxHp, G.hp + Math.round(G.maxHp * C.regionClearHeal));
    G.banners.push({ t: 2.4, title: 'REGION CLEARED', sub: b.d.n + ' defeated  ·  +' + fmt(c) + ' coins', c: '#7fff9a' });
    enterRegion(G.n + 1, G.z + 12, false);
  }
}

function hurt(n) {
  if (n <= 0 || C.godMode || G.inv > 0 || G.state !== 'play') return false;
  if (Math.random() < metaEff('dodge')) { G.inv = 0.3; sfx('dodge'); floatText(G.px, G.z, 'DODGE', '#bfe6ff', 0.7, 1.6); return false; }
  if (G.shields > 0) { G.shields--; G.inv = C.iFrames; sfx('shieldBreak'); floatText(G.px, G.z, 'SHIELD', '#7cc4ff', 0.8, 1.6); ring(G.px, G.z, 1, '#7cc4ff'); return false; }
  G.hp -= n; G.inv = C.iFrames; G.flash = 0.3; G.shake += 0.45 * C.screenShake; sfx('hurt');
  burst(G.px, G.z, 0.7, '#2f7bf0', 10);
  if (G.hp <= 0) die();
  return true;
}
function die() { sfx('die'); G.hp = 0; G.state = 'dead'; G.deadT = 0; S.stats.deaths++; saveGame(); if (hooks.onDeath) hooks.onDeath(); }

function fire(s) {
  if (G.bullets.length > 700) return;
  sfx('shot', G.weapon);
  const n = s.streams;
  // dual wield: volleys alternate between the guns
  const gx = G.dual ? [0.2, -0.26, 0.3, -0.36, 0.2, -0.26, 0.3][(G.fireSide = (G.fireSide + 1) % (Math.min(G.dual, 3) + 1))] : 0.18;
  for (let i = 0; i < n; i++) {
    const o = i - (n - 1) / 2, ang = o * (s.w.spread + 0.02) + (Math.random() - 0.5) * s.w.spread * 0.5;
    G.bullets.push({ x: G.px + gx + o * 0.14, z: G.z + 0.6, vx: ang * C.bulletSpeed, dist: 0, range: s.range, dmg: s.dmg, pierce: s.pierce, hits: null, c: s.w.col });
  }
}
const spans = (b, z0, tz, r) => b.z >= tz - r && z0 <= tz + r;
function bulletHit(b, z0) {
  if (C.gatesBlockBullets) for (const g of G.gates) {
    if (!g.used && g.z > z0 && g.z <= b.z) {
      const sd = g.sides[b.x < 0 ? 0 : 1], d = GATES[sd.type];
      if (d) sd.value = Math.min(sd.value + d.perHit * C.gateHitGain, d.cap !== undefined ? d.cap : d.max * C.gateCapMult);
      sd.flash = 0.06; sfx('gatehit'); return true;
    }
  }
  for (const h of G.hazards) {
    if (h.dead) continue;
    if (h.k === 'wall') { if (h.z > z0 && h.z <= b.z && Math.abs(b.x - h.gx) > h.gw / 2) return true; }
    else if (h.k === 'roller' || h.k === 'turret') { if (h.hp > 0 && spans(b, z0, h.z, 0.6) && Math.abs(b.x - h.x) < 0.68) { hitHazard(h, rollCrit(b.dmg)); return true; } }
    else if (h.k === 'mine') { if (spans(b, z0, h.z, 0.3) && Math.abs(b.x - h.x) < 0.35) { mineBoom(h); return true; } }
  }
  for (const br of G.barrels) if (br.hp > 0 && spans(b, z0, br.z, BARREL_R) && Math.abs(b.x - br.x) < BARREL_R + 0.08) { damageBarrel(br, rollCrit(b.dmg)); return true; }
  for (const e of G.enemies) {
    if (e.hp <= 0 || !spans(b, z0, e.z, e.r) || Math.abs(b.x - e.x) >= e.r + 0.08) continue;
    if (b.hits && b.hits.includes(e.id)) continue;
    damageEnemy(e, rollCrit(b.dmg));
    if (b.pierce > 0) { b.pierce--; (b.hits || (b.hits = [])).push(e.id); continue; }
    return true;
  }
  const bo = G.boss;
  if (bo && bo.active && spans(b, z0, bo.z, 0.9) && Math.abs(b.x - bo.x) < bo.r) {
    if (bo.shieldT > 0) { bo.hit = 0.03; return true; }
    damageBoss(rollCrit(b.dmg)); return true;
  }
  return false;
}
function hitHazard(h, d) {
  h.hp -= d; h.hit = 0.07; logDmg(d);
  if (h.hp <= 0) { sfx('boom', 0.6); h.dead = true; burst(h.x, h.z, 0.6, h.d.c, 12); dropCoins(h.x, h.z, coinValue(2), 2); }
}

function applyGate(sd, g) {
  const d = GATES[sd.type]; if (!d) return;
  const v = Math.trunc(sd.value), b = G.bonus;
  switch (sd.type) {
    case 'dmg': b.dmg = Math.min(C.gateBonusCap, b.dmg + v); break;
    case 'rate': b.rate = Math.min(C.gateBonusCap, b.rate + v); break;
    case 'range': b.range += v; break;
    case 'multi': b.multi = clamp(b.multi + v, 0, C.maxMultiBonus); break;
    case 'pierce': b.pierce = clamp(b.pierce + v, 0, C.maxPierceBonus); break;
    case 'heal': if (v >= 0) G.hp = Math.min(G.maxHp, G.hp + v); else hurt(-v); break;
  }
  floatText(G.px, g.z + 1, gateText(sd), v >= 0 ? '#7cc4ff' : '#ff7a7a', 1.2, 1.8);
  sfx('gate', v >= 0);
}
function gateText(sd) {
  const d = GATES[sd.type]; if (!d) return '?';
  const v = Math.trunc(sd.value);
  return (v >= 0 ? '+' : '') + v + d.suffix + ' ' + d.label;
}

// ---------- boss AI ----------
function bossAttack(b, a) {
  const type = a[0], p = a[2] || {}, ds = dmgScale(G.n), v = C.bossProjSpeed, col = b.d.a || '#ff5a3a';
  switch (type) {
    case 'fan': { const n = p.n || 5, sp = p.spread || 0.22; for (let i = 0; i < n; i++) shootAt(b.x, b.z - 1, v, ds, col, (i - (n - 1) / 2) * sp); break; }
    case 'burst': b.burst = { n: p.n || 8, t: 0 }; break;
    case 'summon': sfx('summon'); for (let i = 0; i < (p.n || 4); i++) addEnemy(p.k, b.x + rnd(-2.5, 2.5), b.z - 1.5 - rnd(0, 2), 0.6, { active: true }); break;
    case 'slam': sfx('slam'); G.waves.push({ z: b.z - 1, gx: rnd(-ROAD + 1, ROAD - 1), gw: p.gap || 1.9, v: p.v || 9, dmg: ds, c: col, hit: false }); G.shake += 0.3 * C.screenShake; break;
    case 'bombs': sfx('warn'); for (let i = 0; i < (p.n || 4); i++) G.marks.push({ x: clamp(i ? G.px + rnd(-2.2, 2.2) : G.px, -ROAD + 0.4, ROAD - 0.4), z: G.z + rnd(-0.4, 1.2), t: 0, delay: 1.3, rad: 1.1, dmg: ds, c: '#ff5a3a' }); break;
    case 'laser': sfx('laserWarn'); G.beams.push({ x: G.px, w: p.w || 1.3, warn: 0.9, dur: 0.8, t: 0, dmg: ds, c: col, z: b.z }); break;
    case 'rain': b.rain = { n: p.n || 10, t: 0, iv: 2 / (p.n || 10) }; break;
    case 'shield': sfx('bshield'); b.shieldT = p.dur || 3; break;
    case 'charge': sfx('roar', 0.7); b.chg = { ph: 'tele', t: 0.8, x: G.px }; break;
  }
}
function updBoss(dt) {
  const b = G.boss, ds = dmgScale(G.n);
  b.t += dt; b.hit = Math.max(0, b.hit - dt); b.shieldT = Math.max(0, b.shieldT - dt);
  b.active = G.phase === (b.mini ? 'mini' : 'boss');
  const p2 = b.d.p2;
  if (p2 && !b.p2 && b.hp < b.maxHp * (p2.at || 0.5)) {
    b.p2 = true; b.cdMul = p2.cdMul || 0.85;
    if (p2.add) for (const a of p2.add) { b.atk.push(a); b.cds.push(1); }
    G.banners.push({ t: 1.4, title: 'ENRAGED!', sub: b.d.n, c: '#ff5050' }); sfx('enraged');
  }
  if (b.chg) {
    const c = b.chg;
    if (c.ph === 'tele') { c.t -= dt; if (c.t <= 0) { c.ph = 'dash'; c.x = G.px; } }
    else if (c.ph === 'dash') {
      b.z -= 18 * dt; b.x += clamp(c.x - b.x, -1, 1) * 6 * dt;
      if (b.z - G.z < 1.6) { if (Math.abs(b.x - G.px) < b.r + PLAYER_R) hurt(2 * ds); c.ph = 'back'; G.shake += 0.4 * C.screenShake; sfx('slam'); }
    } else { b.z += 7 * dt; if (b.z - G.z >= b.hold) b.chg = null; }
  } else {
    const dz = b.z - G.z;
    b.z -= (dz > b.hold ? 3 * C.bossSpeedMult : b.active ? C.bossCreep : 0) * dt;
    b.x += (Math.sin(b.t * 0.6) * 1.3 - b.x) * Math.min(1, 2 * dt);
    if (b.active && b.z - G.z < 1.8) { hurt(2 * ds); b.z = G.z + 4; }
  }
  if (!b.active) return;
  const sp = dt * C.bossAtkSpeed / b.cdMul;
  b.gcd -= sp; for (let i = 0; i < b.cds.length; i++) b.cds[i] -= sp;
  if (b.gcd <= 0 && !b.chg) {
    const ready = b.cds.map((c, i) => c <= 0 ? i : -1).filter(i => i >= 0);
    if (ready.length) { const i = ready[Math.random() * ready.length | 0]; bossAttack(b, b.atk[i]); b.cds[i] = b.atk[i][1]; b.gcd = 0.9; }
  }
  if (b.burst) { b.burst.t -= dt; if (b.burst.t <= 0) { b.burst.t = 0.11; shootAt(b.x, b.z - 1, C.bossProjSpeed * 1.1, ds, b.d.a, rnd(-0.05, 0.05)); if (--b.burst.n <= 0) b.burst = null; } }
  if (b.rain) { b.rain.t -= dt; if (b.rain.t <= 0) { b.rain.t = b.rain.iv; G.marks.push({ x: rnd(-ROAD + 0.4, ROAD - 0.4), z: G.z + rnd(-0.5, 1.5), t: 0, delay: 1.2, rad: 1, dmg: ds, c: b.d.a || '#ff5a3a' }); if (--b.rain.n <= 0) b.rain = null; } }
}

// ---------- enemies ----------
function updEnemy(e, dt) {
  e.hit = Math.max(0, e.hit - dt); e.t += dt;
  if (e.swarm) { // horde minions wait in formation, then march straight at you as one wall
    if (G.phase !== 'swarm') return;
    e.z -= C.swarmSpeed * C.enemySpeedMult * e.sp * dt;
    e.x = clamp(e.x + Math.sin(e.t * 2 + e.ph) * 0.12 * dt, -ROAD + 0.2, ROAD - 0.2);
    if (e.z <= G.z + 0.3) breach(e);
    return;
  }
  const dz = e.z - G.z, d = e.d;
  if (!e.active) { if (dz < C.aggroDist) e.active = true; else return; }
  const sp = C.enemySpeedMult * e.sp * 2.2, home = C.enemyHoming, toward = clamp(G.px - e.x, -1, 1);
  switch (d.b) {
    case 'run': e.z -= sp * 2.2 * dt; e.x += toward * home * 0.4 * dt; break;
    case 'zig': e.z -= sp * 1.3 * dt; e.x += (Math.cos(e.t * 3 + e.ph) * 2.2 + toward * home) * dt; break;
    case 'shoot': {
      const hold = d.hold || 14;
      if (e.shots < (d.ns || 4)) {
        if (dz > hold) e.z -= sp * dt; else e.z = G.z + hold;
        e.x += toward * home * 0.5 * dt;
        e.cd -= dt;
        if (e.cd <= 0 && dz < hold + 5) { e.cd = d.si || 2; e.shots++; shootAt(e.x, e.z - 0.3, C.bossProjSpeed * 0.8, dmgScale(G.n), d.pc || '#ff7a1a'); }
      } else { e.z -= sp * 1.2 * dt; e.x += toward * home * dt; }
      break;
    }
    case 'leap':
      if (e.y > 0 || e.vy > 0) { e.y += e.vy * dt; e.vy -= 16 * dt; e.z -= 9 * dt; e.x += toward * 1.5 * dt; if (e.y <= 0) { e.y = 0; e.vy = 0; } }
      else { e.st -= dt; e.z -= sp * 0.8 * dt; e.x += toward * home * dt; if (e.st <= 0 && dz < 18) { e.vy = 6.5; e.y = 0.01; e.st = rnd(1.8, 2.6); } }
      break;
    case 'boom':
      e.z -= sp * 1.8 * dt; e.x += toward * home * 1.5 * dt;
      if (!e.fuse && dz < 1.8 && Math.abs(G.px - e.x) < 1.5) e.fuse = 0.35;
      if (e.fuse) { e.fuse -= dt; if (e.fuse <= 0) { enemyBoom(e); return; } }
      break;
    case 'heal':
      e.z -= sp * 0.6 * dt; e.x += toward * home * 0.6 * dt; e.cd -= dt;
      if (e.cd <= 0) { e.cd = 3; ring(e.x, e.z, 3.5, '#3affb0'); for (const o of G.enemies) if (o.hp > 0 && (o.x - e.x) ** 2 + (o.z - e.z) ** 2 < 12.25) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.25); }
      break;
    default: e.z -= sp * dt; e.x += toward * home * dt;
  }
  e.x = clamp(e.x, -ROAD + 0.3, ROAD - 0.3);
  if (e.hp > 0 && e.y < 0.8 && Math.abs(e.z - G.z) < e.r + 0.3 && Math.abs(e.x - G.px) < e.r + PLAYER_R) {
    if (d.b === 'boom') { enemyBoom(e); return; }
    e.hp = 0; burst(e.x, e.z, 0.6, d.c, 8);
    hurt((d.d || 1) * dmgScale(G.n) * (e.elite ? 2 : 1));
  }
  if (e.z < G.z - 4) e.hp = 0;
}
function separate() {
  const list = G.enemies;
  for (let i = 0; i < list.length; i++) {
    const a = list[i]; if (!a.active || a.hp <= 0 || a.swarm || a.z - G.z > 32) continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j]; if (!b.active || b.hp <= 0 || b.swarm) continue;
      const dx = b.x - a.x, dz = b.z - a.z, min = (a.r + b.r) * 0.9, d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-6) { const d = Math.sqrt(d2), k = (min - d) * 0.5 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
    }
  }
}
// Fences / walls are solid for enemies too: anyone reaching one outside the gap is held at it
// and slides sideways toward the gap (runs after movement and separation, so nothing pushes through).
function fenceBlock(e, walls, dt) {
  for (const h of walls) {
    if (e.pz < h.z || e.z >= h.z + 0.3) continue;            // not crossing this fence this frame
    const off = e.x - h.gx, half = h.gw / 2 - e.r * 0.7;
    if (Math.abs(off) <= half) continue;                       // walking through the gap
    e.z = h.z + 0.3;
    e.x -= Math.sign(off) * Math.min(Math.abs(off) - half, 2.5 * C.enemySpeedMult * e.sp * dt);
    if (e.y > 0) { e.y = 0; e.vy = 0; }
  }
}

// ---------- hazards ----------
function inRect(h) { return G.px + 0.2 > h.x0 && G.px - 0.2 < h.x1 && G.z > h.z0 && G.z < h.z1; }
function updHazard(h, dt, prevZ) {
  const ds = dmgScale(G.n);
  h.hit = Math.max(0, (h.hit || 0) - dt);
  switch (h.k) {
    case 'spikes': if (inRect(h)) hurt(ds); break;
    case 'pool':
      if (inRect(h)) {
        if (h.d.fx === 'dot') hurt(ds);
        else if (h.d.fx === 'slow') G.slow = 0.2;
        else G.slip = 0.35;
      }
      break;
    case 'wall':
      if (!h.passed && G.z >= h.z) { h.passed = true; if (Math.abs(G.px - h.gx) > h.gw / 2 - 0.1) { hurt(2 * ds); burst(G.px, h.z, 0.8, h.d.c, 12); } }
      break;
    case 'roller':
      if (h.dead) break;
      if (!h.active && h.z - G.z < 45) h.active = true;
      if (h.active) { h.z -= h.v * C.enemySpeedMult * dt; h.rot += h.v * dt; }
      if (Math.abs(h.z - G.z) < h.r + 0.3 && Math.abs(h.x - G.px) < h.r + PLAYER_R) { h.dead = true; hurt(2 * ds); burst(h.x, h.z, 0.6, h.d.c, 12); }
      break;
    case 'mine':
      if (h.dead) break;
      if (h.fuse > 0) { h.fuse -= dt; if (h.fuse <= 0) mineBoom(h); }
      else if (Math.abs(h.z - G.z) < 1.1 && Math.abs(h.x - G.px) < 1.1) h.fuse = 0.35;
      break;
    case 'laser':
      h.t += dt; if (h.t >= h.per) { h.t -= h.per; h.side ^= 1; }
      if (!h.passed && G.z >= h.z) { h.passed = true; if ((G.px < 0 ? 0 : 1) === h.side) { hurt(ds); burst(G.px, h.z, 1, h.d.c, 10); } }
      break;
    case 'turret': {
      if (h.dead) break;
      const dz = h.z - G.z;
      if (dz > 3 && dz < 36) { h.cd -= dt; if (h.cd <= 0) { h.cd = 1.6; shootAt(h.x, h.z, C.bossProjSpeed * 0.8, ds, '#ff5a3a'); } }
      break;
    }
    case 'geyser':
      h.t = (h.t + dt) % GEY_PER;
      if (h.t > GEY_WARN && h.t < GEY_WARN + GEY_ON && Math.abs(G.px - h.x) < 0.85 && Math.abs(G.z - h.z) < 0.85) hurt(ds);
      break;
  }
}
const hazEnd = h => h.z1 !== undefined ? h.z1 : h.z;

// ---------- particles & text ----------
function part(x, z, y, vx, vz, vy, c, sz) { if (G.parts.length < 450) G.parts.push({ x, z, y, vx, vz, vy, life: 0.4 + Math.random() * 0.4, c, sz }); }
function burst(x, z, y, c, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * 4; part(x, z, y, Math.cos(a) * v, Math.sin(a) * v, 2 + Math.random() * 4, c, 0.1); } }
// paint splat decal on the road (visual only); oldest ones go first when there are too many
function splat(x, z, c, r) { if (G.splats.length >= 70) G.splats.shift(); G.splats.push({ x, z, c, r, life: 3.5, seed: Math.random() * 99 }); }
function ring(x, z, r, c) { G.parts.push({ x, z, y: 0.05, vx: 0, vz: 0, vy: 0, life: 0.35, ring: r, c }); }
function floatText(x, z, text, c, life, y) { G.floats.push({ x, z, y: y || 1.2, text, c, life: life || 1, max: life || 1 }); }
function fmt(v) {
  if (v >= 1e9) return (v / 1e9).toFixed(1) + 'B';
  if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (v >= 1e4) return (v / 1e3).toFixed(1) + 'K';
  return v >= 100 ? Math.round(v) + '' : (Math.round(v * 10) / 10) + '';
}

// ---------- main update ----------
function update(dt) {
  if (G.state !== 'play') return;
  G.t += dt;
  const s = G.s = stats();
  G.inv = Math.max(0, G.inv - dt); G.flash = Math.max(0, G.flash - dt); G.shake = Math.max(0, G.shake - dt * 2.5);
  G.slow = Math.max(0, G.slow - dt); G.slip = Math.max(0, G.slip - dt); G.coinPulse = Math.max(0, G.coinPulse - dt);
  while (G.si < G.sched.length && G.sched[G.si][0] < G.z + VIEW) G.sched[G.si++][1]();

  // forward motion & stops (horde, mini-boss, boss)
  const prevZ = G.z;
  G.runV = G.phase === 'run' ? C.runSpeed * (G.slow > 0 ? 0.55 : 1) : 0;
  G.z += G.runV * dt;
  if (G.phase === 'run') {
    const sz = G.swarmZs[G.swarmI];
    if (sz !== undefined) {
      if (!G.swarm && G.z >= sz - 36) spawnSwarm(sz);
      if (G.swarm && G.z >= sz) { G.z = sz; G.phase = 'swarm'; G.swarm.started = true; SwarmLog.tries[G.n] = (SwarmLog.tries[G.n] || 0) + 1; }
    }
  }
  if (G.phase === 'run') {
    if (!G.boss) {
      if (!G.miniDone && G.z >= G.miniZ - 28) spawnBoss(true, G.miniZ + 24);
      else if (G.miniDone && G.z >= G.regEnd - 28) spawnBoss(false, G.regEnd + 26);
    }
    if (!G.miniDone && G.z >= G.miniZ) { G.z = G.miniZ; G.phase = 'mini'; }
    else if (G.miniDone && G.z >= G.regEnd) { G.z = G.regEnd; G.phase = 'boss'; }
    ambient(dt);
  }

  // steering (target x set by input/bot; actual x eases toward it — slippery on ice)
  G.tx = clamp(G.tx + ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * C.keySteerSpeed * dt, -ROAD + 0.35, ROAD - 0.35);
  const resp = G.slip > 0 ? 2.2 : C.steerResponse;
  G.px = clamp(G.px + (G.tx - G.px) * Math.min(1, resp * dt), -ROAD + 0.35, ROAD - 0.35);

  // firing
  G.fireAcc += dt * s.rate;
  while (G.fireAcc >= 1) { G.fireAcc -= 1; fire(s); }

  let n = 0;
  for (const b of G.bullets) {
    const z0 = b.z, step = C.bulletSpeed * dt;
    b.z += step + G.runV * dt; b.x += b.vx * dt; b.dist += step;
    if (b.dist > b.range || Math.abs(b.x) > ROAD + 1.2 || bulletHit(b, z0)) continue;
    G.bullets[n++] = b;
  }
  G.bullets.length = n;

  for (const g of G.gates) {
    for (const sd of g.sides) sd.flash = Math.max(0, sd.flash - dt);
    if (g.used) { g.fade = Math.max(0, g.fade - dt * 3); continue; }
    if (G.z >= g.z) { g.used = true; applyGate(g.sides[G.px < 0 ? 0 : 1], g); }
  }
  G.gates = G.gates.filter(g => g.fade > 0 && g.z > G.z - 8);

  for (const br of G.barrels) {
    br.hit = Math.max(0, br.hit - dt);
    if (br.hp > 0 && Math.abs(br.z - G.z) < BARREL_R + 0.2 && Math.abs(br.x - G.px) < BARREL_R + PLAYER_R) { br.hp = 0; burst(br.x, br.z, 0.6, '#c8a060', 14); hurt(dmgScale(G.n)); }
  }
  G.barrels = G.barrels.filter(b => b.hp > 0 && b.z > G.z - 6);

  for (const h of G.hazards) updHazard(h, dt, prevZ);
  G.hazards = G.hazards.filter(h => !h.dead && hazEnd(h) > G.z - 6);

  const walls = G.hazards.filter(h => h.k === 'wall' && !h.dead);
  for (const e of G.enemies) if (e.hp > 0) { e.pz = e.z; updEnemy(e, dt); }
  separate();
  if (walls.length) for (const e of G.enemies) if (e.hp > 0 && !e.swarm) fenceBlock(e, walls, dt);
  G.enemies = G.enemies.filter(e => e.hp > 0);
  if (G.swarm) {
    let left = 0; for (const e of G.enemies) if (e.swarm) left++;
    G.swarm.left = left;
    if (G.swarm.started && !left && G.state === 'play') swarmCleared();
  }
  updDrops(dt);

  if (G.boss) updBoss(dt);

  for (const p of G.eproj) {
    p.x += p.vx * dt; p.z += p.vz * dt; p.life -= dt;
    if (Math.abs(p.z - G.z) < 0.4 && Math.abs(p.x - G.px) < 0.42) { p.life = 0; burst(p.x, p.z, 1, p.c, 6); hurt(p.dmg); }
    if (p.z < G.z - 3 || Math.abs(p.x) > ROAD + 3) p.life = 0;
  }
  G.eproj = G.eproj.filter(p => p.life > 0);

  for (const m of G.marks) {
    m.t += dt;
    if (m.t >= m.delay) {
      m.done = true; ring(m.x, m.z, m.rad, m.c); burst(m.x, m.z, 0.3, m.c, 10); G.shake += 0.15 * C.screenShake; sfx('boom', { x: m.x, s: 0.6 });
      if (Math.abs(G.px - m.x) < m.rad + PLAYER_R * 0.5 && Math.abs(G.z - m.z) < m.rad) hurt(m.dmg);
    }
  }
  G.marks = G.marks.filter(m => !m.done && m.z > G.z - 4);

  for (const w of G.waves) {
    w.z -= w.v * dt;
    if (!w.hit && w.z <= G.z + 0.3) { w.hit = true; if (Math.abs(G.px - w.gx) > w.gw / 2 - 0.1) hurt(w.dmg); }
  }
  G.waves = G.waves.filter(w => w.z > G.z - 3);

  for (const b of G.beams) {
    b.t += dt;
    if (!b.on && b.t > b.warn) { b.on = true; sfx('beam'); }
    if (b.t > b.warn && b.t < b.warn + b.dur && Math.abs(G.px - b.x) < b.w / 2 + PLAYER_R * 0.5) hurt(b.dmg);
  }
  G.beams = G.beams.filter(b => b.t < b.warn + b.dur);

  for (const p of G.parts) { p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.vy -= 14 * dt; if (p.y < 0) { p.y = 0; p.vy *= -0.3; } p.life -= dt; }
  G.parts = G.parts.filter(p => p.life > 0);
  for (const sp of G.splats) sp.life -= dt;
  G.splats = G.splats.filter(sp => sp.life > 0 && sp.z > G.z - 8);
  for (const f of G.floats) { f.y += dt * 1.6; f.life -= dt; }
  G.floats = G.floats.filter(f => f.life > 0);
  if (G.banners.length) { G.banners[0].t -= dt; if (G.banners[0].t <= 0) G.banners.shift(); }
  while (G.dmgLog.length && G.dmgLog[0][0] < G.t - 3) G.dmgLog.shift();
}

function ambient(dt) {
  const a = G.region.amb || {};
  if (a.rain && C.ambientMult > 0) {
    G.rainT -= dt * C.ambientMult;
    if (G.rainT <= 0) {
      G.rainT = a.rain.every * rnd(0.7, 1.3);
      G.marks.push({ x: clamp(G.px + rnd(-1.2, 1.2), -ROAD + 0.5, ROAD - 0.5), z: G.z + G.runV * 1.3 + rnd(-1, 2), t: 0, delay: 1.3, rad: 1, dmg: dmgScale(G.n), c: a.rain.c });
    }
  }
  if (a.wind) {
    const w = G.wind;
    if (w.dur > 0) { w.dur -= dt; G.tx += w.v * dt; G.px += w.v * dt; }
    else { w.t -= dt; if (w.t <= 0) { sfx('gust'); w.v = w.nv * a.wind.force; w.dur = 2.2; w.t = rnd(4, 7); w.nv = Math.random() < 0.5 ? -1 : 1; } }
  }
}

// ---------- debug skips ----------
function skipTo(which) {
  if (!G || G.state !== 'play') return;
  if (which === 'swarm') {
    const sz = G.swarmZs[G.swarmI]; if (sz === undefined) return;
    G.z = Math.max(G.z, sz - 40); if (G.z > G.miniZ) G.miniDone = true;
  }
  else if (which === 'boss') { G.miniDone = true; G.z = Math.max(G.z, G.regEnd - 30); }
  else if (!G.miniDone) G.z = Math.max(G.z, G.miniZ - 30);
  G.boss = null; G.phase = 'run'; G.swarm = null;
  G.enemies = []; G.barrels = []; G.gates = []; G.hazards = []; G.eproj = []; G.marks = [];
  while (G.swarmI < G.swarmZs.length && G.swarmZs[G.swarmI] < G.z + 30) G.swarmI++;
  while (G.si < G.sched.length && G.sched[G.si][0] < G.z + 5) G.si++;
}
