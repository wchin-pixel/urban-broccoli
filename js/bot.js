// ============================================================
//  BOT + BALANCE SIM — an autoplayer that steers by scoring lanes,
//  and a fast headless simulation of the whole campaign that buys
//  upgrades between runs and reports hours-to-reach each region.
// ============================================================
const GATE_VAL = { dmg: 0.06, rate: 0.06, range: 0.04, multi: 1.5, pierce: 1, heal: 0.3 };

function botSteer() {
  if (G.phase === 'swarm') { // sweep toward the most urgent part of the horde wall
    let best = G.px, bs = Infinity;
    for (const e of G.enemies) if (e.swarm && e.hp > 0) { const sc = e.z - G.z + Math.abs(e.x - G.px) * 0.8; if (sc < bs) { bs = sc; best = e.x; } }
    for (const p of G.eproj) if (Math.abs(p.x - best) < 0.6 && p.z - G.z < 4) best += best > 0 ? -1 : 1;
    G.tx = clamp(best, -2.6, 2.6); return;
  }
  const run = G.runV, look = Math.max(run, 0.1);
  let best = G.px, bestC = Infinity;
  const g = G.gates.find(g => !g.used && g.z > G.z && g.z - G.z < 16);
  for (let x = -2.6; x <= 2.61; x += 0.35) {
    let c = Math.abs(x - G.px) * 0.35;
    if (g) c -= GATE_VAL[g.sides[x < 0 ? 0 : 1].type] * Math.trunc(g.sides[x < 0 ? 0 : 1].value) * 4;
    for (const h of G.hazards) {
      if (h.dead) continue;
      const dz = (h.z0 !== undefined ? h.z0 : h.z) - G.z;
      switch (h.k) {
        case 'wall': if (dz > 0 && dz < 10 && Math.abs(x - h.gx) > h.gw / 2 - 0.4) c += 40; break;
        case 'laser': if (dz > 0 && dz < 10) { const t = dz / look, side = h.side ^ (Math.floor((h.t + t) / h.per) & 1); if ((x < 0 ? 0 : 1) === side || Math.abs(x) < 0.4) c += 30; } break;
        case 'spikes': case 'pool': if (dz < 7 && G.z < h.z1 && x > h.x0 - 0.45 && x < h.x1 + 0.45) c += (h.k === 'spikes' || h.d.fx === 'dot') ? 30 : 8; break;
        case 'roller': if (dz < 10 && dz > -1 && Math.abs(x - h.x) < 1.2) c += 30; break;
        case 'mine': if (dz < 5 && dz > -1 && Math.abs(x - h.x) < 1.4) c += 25; break;
        case 'geyser': if (dz < 4 && dz > -1 && Math.abs(x - h.x) < 1.1) c += 20; break;
      }
    }
    for (const br of G.barrels) { const dz = br.z - G.z; if (dz > 0 && dz < 5 && Math.abs(x - br.x) < 1.05) c += 30; }
    for (const e of G.enemies) {
      const dz = e.z - G.z; if (!e.active || dz < -0.5) continue;
      if (dz < 4 && Math.abs(x - e.x) < e.r + 0.55) c += 14 * (e.d.b === 'boom' ? 2 : 1);
      else if (dz < 26 && Math.abs(x - e.x) < 0.6) c -= 1.2;
    }
    for (const p of G.eproj) {
      const close = run - p.vz; if (close <= 0) continue;
      const t = (p.z - G.z) / close; if (t < 0 || t > 1.1) continue;
      if (Math.abs(x - (p.x + p.vx * t)) < 0.75) c += 22;
    }
    for (const m of G.marks) { const arrive = G.z + run * (m.delay - m.t); if (Math.abs(x - m.x) < m.rad + 0.55 && Math.abs(m.z - arrive) < m.rad + 0.6) c += 30; }
    for (const w of G.waves) if (w.z - G.z < 7 && Math.abs(x - w.gx) > w.gw / 2 - 0.35) c += 35;
    for (const b of G.beams) if (Math.abs(x - b.x) < b.w / 2 + 0.55) c += 35;
    if (G.boss && G.boss.active && Math.abs(x - G.boss.x) < 0.8) c -= 3;
    if (c < bestC) { bestC = c; best = x; }
  }
  G.tx = best;
}

function buy(u) {
  const l = S.up[u.k] || 0, c = upCost(u, l);
  if (l >= u.max || S.coins < c) return false;
  S.coins -= c; S.up[u.k] = l + 1; return true;
}
function botShop() {
  const wts = { dmg: 1, rate: 0.9, crit: 0.7, hp: 0.6, coin: 0.45, range: 0.25, dodge: 0.35, armory: 3, shield: 1.2 };
  for (let guard = 0; guard < 2000; guard++) {
    let bu = null, bs = 0;
    for (const u of UPGRADES) {
      const l = S.up[u.k] || 0; if (l >= u.max) continue;
      if (u.k === 'armory' && l >= weaponCap(S.maxRegion)) continue;
      const c = upCost(u, l); if (c > S.coins) continue;
      const sc = wts[u.k] / c; if (sc > bs) { bs = sc; bu = u; }
    }
    if (!bu) break; buy(bu);
  }
}

const Sim = { on: false, d: null, backup: null };
// horde stat-check results: overall clear rate and per region ({ tries, wins, rate })
function simSwarm() {
  const t = { ...SwarmLog.tries }, w = { ...SwarmLog.wins };
  const T = Object.values(t).reduce((a, b) => a + b, 0), Wn = Object.values(w).reduce((a, b) => a + b, 0);
  return { tries: t, wins: w, total: T, won: Wn, rate: T ? Wn / T : 0 };
}
function simStart(target, hours) {
  if (Sim.on) return;
  Sim.backup = { S, G, bot: C.bot, god: C.godMode, ts: C.timeScale };
  S = freshSave(); C.godMode = false;
  Sim.on = true;
  Sim.d = { target, hours, reach: { 0: 0 }, deaths: {}, runs: 0, last: 0, done: false };
  Sim.logBackup = { tries: SwarmLog.tries, wins: SwarmLog.wins }; SwarmLog.tries = {}; SwarmLog.wins = {};
  simNewRun();
}
function simNewRun() { botShop(); newRun(S.maxRegion); Sim.d.runs++; }
function simChunk(ms) {
  const t0 = performance.now(), dt = 1 / 30, d = Sim.d;
  while (performance.now() - t0 < ms) {
    for (let i = 0; i < 40; i++) {
      if (G.state === 'play') {
        botSteer(); update(dt); S.stats.time += dt;
        if (S.maxRegion > d.last) {
          for (let n = d.last + 1; n <= S.maxRegion; n++) { d.reach[n] = S.stats.time; (d.arrive || (d.arrive = {}))[n] = { up: { ...S.up }, snap: JSON.parse(JSON.stringify(S.snaps[n] || null)) }; }
          d.last = S.maxRegion;
        }
      } else {
        d.deaths[G.n] = (d.deaths[G.n] || 0) + 1;
        if (S.maxRegion >= d.target || S.stats.time > d.hours * 3600) return simEnd();
        simNewRun();
      }
      if (S.maxRegion >= d.target) return simEnd();
    }
  }
  return false;
}
function simEnd() {
  const d = Sim.d; d.done = true; d.time = S.stats.time; d.up = { ...S.up }; d.final = S.maxRegion;
  d.swarm = simSwarm(); SwarmLog.tries = Sim.logBackup.tries; SwarmLog.wins = Sim.logBackup.wins;
  S = Sim.backup.S; G = Sim.backup.G; C.bot = Sim.backup.bot; C.godMode = Sim.backup.god;
  Sim.on = false;
  return true;
}
