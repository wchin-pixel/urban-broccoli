// ============================================================
//  Balance console helpers — paste into DevTools on the running game (http://localhost:8765).
//  Not loaded by the game. See AGENTS.md §7 for the method.
//
//  Full-campaign sim (bot from a fresh save; your real save is untouched):
//    __start({ swarmHp: 1.4 })  // optional config overrides, restored when the sim ends
//    __step()                   // call repeatedly; prints progress, then a summary
//
//  Per-region horde calibration (needs a finished __start/__step run first, for arrival states):
//    __calStart()               // options: __calStart({ tries: 20, iters: 8, target: 0.7 })
//    __work()                   // call repeatedly until it prints DONE; then __calResult()
// ============================================================

window.__start = (over = {}, hours = 40, target = 12) => {
  const R = window.__gr;
  window.__keep = {};
  for (const k in over) { __keep[k] = R.C[k]; R.C[k] = over[k]; }
  R.sim.d = null; R.simStart(target, hours); window.__over = over;
  return 'sim started';
};

window.__step = (ms = 18000) => {
  const R = window.__gr, t0 = performance.now();
  while (R.sim.on && performance.now() - t0 < ms) R.simChunk(3000);
  const d = R.sim.d;
  if (R.sim.on) return 'running ' + (R.S.stats.time / 3600).toFixed(1) + 'h  region=' + R.S.maxRegion + '  runs=' + d.runs + '  horde=' + Math.round(simSwarm().rate * 100) + '%';
  for (const k in __keep) R.C[k] = __keep[k];
  window.__arrive = d.arrive || {}; __arrive[0] = { up: {}, snap: null };
  const per = []; for (let n = 1; n <= d.target; n++) if (d.reach[n] !== undefined) per.push(n + ':' + ((d.reach[n] - d.reach[n - 1]) / 60).toFixed(0) + 'm');
  const sr = []; for (let n = 0; n < 12; n++) if (d.swarm.tries[n]) sr.push(n + ':' + (d.swarm.wins[n] || 0) + '/' + d.swarm.tries[n]);
  return JSON.stringify(__over) + ' => ' + (d.time / 3600).toFixed(1) + 'h  runs=' + d.runs + '  final=' + d.final +
    '\nminutes per region [' + per.join(' ') + ']\nHORDE ' + Math.round(d.swarm.rate * 100) + '%  per region won/tried [' + sr.join(' ') + ']' +
    '\ndeaths ' + JSON.stringify(d.deaths) + '\nupgrades ' + JSON.stringify(d.up);
};

// One horde attempt in region n at a given hordeMul, from that region's arrival state.
// Returns 1 = cleared, 0 = failed, -1 = died before reaching the horde (not counted).
window.__attempt = (n, mul) => {
  const arr = __arrive[n], R = REGIONS[n % REGIONS.length], keep = R.hordeMul;
  R.hordeMul = mul;
  S = freshSave(); S.up = { ...arr.up }; S.maxRegion = n; if (arr.snap) S.snaps[n] = JSON.parse(JSON.stringify(arr.snap));
  newRun(n);
  const w0 = SwarmLog.wins[n] || 0, t0 = SwarmLog.tries[n] || 0; let t = 0;
  while (t < 400 && G.state === 'play' && G.n === n && G.swarmI === 0) { botSteer(); update(1 / 30); t += 1 / 30; }
  R.hordeMul = keep;
  return (SwarmLog.tries[n] || 0) > t0 ? ((SwarmLog.wins[n] || 0) > w0 ? 1 : 0) : -1;
};

window.__calStart = ({ tries = 20, iters = 8, target = 0.7, tol = 0.06 } = {}) => {
  if (!window.__arrive) return 'run __start() / __step() to completion first';
  const last = Math.min(11, Math.max(...Object.keys(__arrive).map(Number)));   // only regions the sim reached
  window.__cal = { n: 0, last, it: 0, mul: REGIONS[0].hordeMul || 1, lo: 0, hi: Infinity, best: null, tried: 0, won: 0, att: 0, res: {}, tries, iters, target, tol, hist: [] };
  return 'calibration ready';
};

// Bisection per region on hordeMul (absolute value) toward the target clear rate.
window.__work = (ms = 18000) => {
  const c = __cal, bS = S, bG = G, simOn = Sim.on; Sim.on = true;   // Sim.on blocks saveGame()
  const t0 = performance.now();
  try {
    while (c.n <= c.last && performance.now() - t0 < ms) {
      const r = __attempt(c.n, c.mul); c.att++; if (r >= 0) { c.tried++; c.won += r; }
      if (c.tried < c.tries && c.att < c.tries * 4) continue;
      const rate = c.tried ? c.won / c.tried : 0;
      c.hist.push(c.n + '@' + c.mul.toFixed(3) + ':' + c.won + '/' + c.tried);
      if (!c.best || Math.abs(rate - c.target) < Math.abs(c.best.rate - c.target)) c.best = { mul: c.mul, rate };
      c.it++;
      if (c.it >= c.iters || Math.abs(rate - c.target) <= c.tol) {
        c.res[c.n] = c.best; c.n++; c.it = 0; c.lo = 0; c.hi = Infinity; c.best = null;
        c.mul = c.n <= c.last ? (REGIONS[c.n].hordeMul || 1) : 1;
      } else if (rate > c.target) { c.lo = c.mul; c.mul = isFinite(c.hi) ? Math.sqrt(c.lo * c.hi) : c.mul * 2; }
      else { c.hi = c.mul; c.mul = c.lo ? Math.sqrt(c.lo * c.hi) : c.mul / 2; }
      c.tried = 0; c.won = 0; c.att = 0;
    }
  } finally { S = bS; G = bG; Sim.on = simOn; }
  return (c.n > c.last ? 'DONE ' : '') + 'n=' + c.n + ' it=' + c.it + ' mul=' + c.mul.toFixed(3) + ' | recent ' + c.hist.slice(-5).join(' ') + ' | ' + __calResult();
};

window.__calResult = () => JSON.stringify(Object.fromEntries(Object.entries(__cal.res).map(([k, v]) => [REGIONS[k].name, v.mul.toFixed(2) + ' (' + Math.round(v.rate * 100) + '%)'])));
