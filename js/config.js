// ============================================================
//  GUN RUNNER — tunables. The in-game tuning panel edits C live.
//  Region content (enemies, hazards, bosses) lives in regions.js.
// ============================================================
const DEFAULTS = {
  // Run
  runSpeed: 8.5, steerSensitivity: 1.2, keySteerSpeed: 9, steerResponse: 20, mouseFollow: false,
  regionLength: 2000, segmentSpacing: 24, startSafeZone: 30,
  // Player
  baseHp: 5, iFrames: 0.6, baseDamage: 1, bulletSpeed: 45, baseRange: 26, maxFireRate: 30, maxStreams: 9,
  maxPierce: 6, critMult: 2.5, regionClearHeal: 0.5,
  // Enemy scaling
  enemyHpBase: 1.8, hpGrowth: 2.2, intraRamp: 0.6, enemySpeedMult: 1, enemyHoming: 0.6, aggroDist: 42, enemyDmgStep: 4,
  armorScale: 0.12,
  // Spawning
  hordeBase: 12, hordePerRegion: 0.12, hordeGrowth: 0.8, hordeWidth: 1.6,
  wGate: 2.2, wBarrels: 1.4, wHorde: 3.5, wHazard: 2.5, wMixed: 2, wElite: 0.8, ambientMult: 1,
  // Gates & barrels
  gateBadChance: 0.4, gateHitGain: 1, gateCapMult: 2, gatesBlockBullets: true, carryOver: 1, gateBonusCap: 3000, maxMultiBonus: 4, maxPierceBonus: 3, barrelHp: 6,
  wBarrelWeapon: 0.7, wBarrelCoins: 1, wBarrelExplode: 1, wBarrelHeal: 0.6, wBarrelShield: 0.35,
  explodeRadius: 3.5, explodeDmg: 8, weaponUpChance: 0.5,
  // Run power: in-run bonuses carry between regions. At each region start enemies scale by (run power / runFree)^runAdapt,
  // so you keep a runFree× head start from what you carried and the rest is matched by tougher enemies.
  runAdapt: 0.65, runFree: 2,
  // Dual wield: a pickup of the gun you already hold adds a gun (each level ×dmg and ×rate)
  maxDual: 3, dualDmg: 0.35, dualRate: 0.2,
  // Horde stat check: the road stops and a screen-filling swarm must be wiped out
  swarmsPerRegion: 1, swarmCount: 45, swarmCountGrowth: 0.15, swarmHp: 1.55, swarmHpGrowth: 0.2, swarmSpeed: 1.6, swarmDist: 16, swarmBreachDmg: 1, swarmCoins: 40,
  // Bosses
  bossHpMult: 1, miniHpMult: 1, bossCreep: 0.25, bossSpeedMult: 1, bossAtkSpeed: 1, bossProjSpeed: 13,
  // Economy (pacing toward the 10–20 h target lives mostly here)
  coinMult: 1, coinGrowth: 1.8, costGrowth: 1.22, bossCoins: 60, miniCoins: 20, coinMagnet: 9,
  // Feel / debug
  screenShake: 1, heroScale: 2.4, damageNumbers: false, timeScale: 1, showDebug: false, showHitboxes: false, godMode: false, bot: false
};

// [key, label, min, max, step, restartRequired]; step 'b' = checkbox
const SCHEMA = [
  ['Run & player', [
    ['runSpeed', 'Run speed', 3, 20, 0.5], ['steerSensitivity', 'Drag sensitivity', 0.3, 3, 0.05],
    ['keySteerSpeed', 'Keyboard steer speed', 2, 20, 0.5], ['steerResponse', 'Steer response (snappiness)', 3, 40, 1],
    ['mouseFollow', 'Mouse follow (no click)', 0, 0, 'b'], ['baseHp', 'Base HP', 1, 30, 1, 1],
    ['iFrames', 'Invulnerability after hit (s)', 0, 2, 0.05], ['regionClearHeal', 'Heal on region clear (×max)', 0, 1, 0.05]]],
  ['Shooting', [
    ['baseDamage', 'Base damage ×', 0.25, 5, 0.05], ['bulletSpeed', 'Bullet speed', 10, 120, 1],
    ['baseRange', 'Base range', 8, 80, 1], ['maxFireRate', 'Fire rate cap (shots/s)', 2, 60, 1],
    ['maxStreams', 'Multishot cap', 1, 15, 1], ['maxPierce', 'Pierce cap', 0, 15, 1], ['critMult', 'Crit damage ×', 1, 6, 0.1]]],
  ['Region & layout', [
    ['regionLength', 'Region length', 300, 5000, 50, 1], ['segmentSpacing', 'Segment spacing', 10, 80, 1, 1],
    ['wGate', 'Weight: gates', 0, 10, 0.1, 1], ['wBarrels', 'Weight: barrels', 0, 10, 0.1, 1],
    ['wHorde', 'Weight: hordes', 0, 10, 0.1, 1], ['wHazard', 'Weight: hazards', 0, 10, 0.1, 1],
    ['wMixed', 'Weight: horde + hazard', 0, 10, 0.1, 1], ['wElite', 'Weight: elites', 0, 10, 0.1, 1],
    ['ambientMult', 'Ambient hazard rate ×', 0, 4, 0.1]]],
  ['Enemies', [
    ['enemyHpBase', 'Enemy HP base', 0.2, 10, 0.1, 1], ['hpGrowth', 'HP growth per region ×', 1, 4, 0.01, 1],
    ['intraRamp', 'HP ramp within region', 0, 3, 0.05, 1], ['enemySpeedMult', 'Enemy speed ×', 0, 3, 0.05],
    ['enemyHoming', 'Enemy homing', 0, 3, 0.05], ['aggroDist', 'Aggro distance', 10, 80, 1],
    ['enemyDmgStep', 'Regions per +1 enemy damage', 1, 12, 1], ['armorScale', 'Armor strength', 0, 1, 0.01, 1],
    ['hordeBase', 'Horde size (region 1)', 1, 40, 1, 1], ['hordePerRegion', 'Horde growth per region', 0, 0.5, 0.01, 1],
    ['hordeGrowth', 'Horde growth within region', 0, 3, 0.05, 1], ['hordeWidth', 'Horde spread', 0, 2.6, 0.1, 1]]],
  ['Gates & barrels', [
    ['gateBadChance', 'Bad gate chance', 0, 1, 0.05, 1], ['gateHitGain', 'Gate value per hit ×', 0, 4, 0.1],
    ['gateCapMult', 'Gate max value (× its roll max)', 1, 5, 0.1], ['gateBonusCap', 'Max total DMG/RATE bonus %', 50, 2000, 10],
    ['carryOver', 'Gate bonuses kept into next region', 0, 1, 0.05], ['runAdapt', 'Enemy scaling to run power (0 = none)', 0, 1.5, 0.05], ['runFree', 'Carried power kept as head start ×', 1, 10, 0.1],
    ['weaponUpChance', 'Gun barrel: chance of next tier (vs same gun)', 0, 1, 0.05],
    ['maxDual', 'Max dual-wield level', 0, 6, 1], ['dualDmg', 'Dual: damage per level', 0, 2, 0.05], ['dualRate', 'Dual: fire rate per level', 0, 1, 0.05],
    ['gatesBlockBullets', 'Gates absorb bullets', 0, 0, 'b'], ['barrelHp', 'Barrel HP (× enemy scale)', 1, 40, 1, 1],
    ['wBarrelWeapon', 'Barrel: weapon', 0, 5, 0.05, 1], ['wBarrelCoins', 'Barrel: coins', 0, 5, 0.05, 1],
    ['wBarrelExplode', 'Barrel: explosive', 0, 5, 0.05, 1], ['wBarrelHeal', 'Barrel: heal', 0, 5, 0.05, 1],
    ['wBarrelShield', 'Barrel: shield', 0, 5, 0.05, 1], ['explodeRadius', 'Explosion radius', 1, 8, 0.25],
    ['explodeDmg', 'Explosion dmg (× enemy scale)', 1, 50, 1]]],
  ['Horde stat check', [
    ['swarmsPerRegion', 'Hordes per region', 0, 4, 1, 1], ['swarmCount', 'Minions per horde (region 1)', 5, 250, 1], ['swarmCountGrowth', 'Horde size growth per region', 0, 1, 0.01],
    ['swarmHp', 'Minion HP (× enemy scale)', 0.05, 10, 0.05], ['swarmHpGrowth', 'Minion HP growth per region', 0, 2, 0.01], ['swarmSpeed', 'Minion advance speed', 0.3, 6, 0.1],
    ['swarmDist', 'Horde start distance', 6, 40, 1], ['swarmBreachDmg', 'Damage per minion that reaches you', 0, 5, 0.5],
    ['swarmCoins', 'Horde clear coin bonus', 0, 300, 5]]],
  ['Bosses', [
    ['bossHpMult', 'Boss HP ×', 0.1, 10, 0.05], ['miniHpMult', 'Mini-boss HP ×', 0.1, 10, 0.05],
    ['bossCreep', 'Boss creep speed', 0, 2, 0.05], ['bossSpeedMult', 'Boss approach speed ×', 0.2, 3, 0.05],
    ['bossAtkSpeed', 'Boss attack speed ×', 0.2, 3, 0.05], ['bossProjSpeed', 'Projectile speed', 3, 40, 0.5]]],
  ['Economy & pacing', [
    ['coinMult', 'Coin gain ×', 0.1, 10, 0.05], ['coinGrowth', 'Coin growth per region ×', 1, 4, 0.01], ['coinMagnet', 'Coin magnet radius', 1, 30, 0.5],
    ['costGrowth', 'Upgrade cost growth ×', 1.02, 2, 0.01], ['bossCoins', 'Boss coin bonus', 0, 500, 5],
    ['miniCoins', 'Mini-boss coin bonus', 0, 200, 5]]],
  ['Feel & debug', [
    ['screenShake', 'Screen shake', 0, 3, 0.1], ['timeScale', 'Time scale', 0.1, 3, 0.05],
    ['heroScale', 'Hero art size (visual only)', 1, 3, 0.05],
    ['damageNumbers', 'Damage numbers', 0, 0, 'b'], ['showDebug', 'Debug overlay (FPS, DPS)', 0, 0, 'b'],
    ['showHitboxes', 'Show hitboxes (H)', 0, 0, 'b'], ['godMode', 'God mode (G)', 0, 0, 'b'],
    ['bot', 'Autoplay bot', 0, 0, 'b']]]
];

// In-run weapon ladder. Gun barrels offer the next tier (capped per region: region 1 up to SMG, region 2 Shotgun, ...)
// or the gun you already hold, which dual-wields it (DUAL ×2, TRIPLE ×3, QUAD ×4).
const WEAPONS = [
  { name: 'Pistol',  rate: 6,   dmg: 1,   pellets: 1, spread: 0,    pierce: 0, col: '#ffe14d' },
  { name: 'SMG',     rate: 10,  dmg: 0.8, pellets: 1, spread: 0.04, pierce: 0, col: '#ffe14d' },
  { name: 'Shotgun', rate: 2.8, dmg: 1.1, pellets: 5, spread: 0.1,  pierce: 0, col: '#ffcf3a' },
  { name: 'Rifle',   rate: 4.5, dmg: 3,   pellets: 1, spread: 0,    pierce: 1, col: '#fff27a' },
  { name: 'Minigun', rate: 15,  dmg: 0.95,pellets: 2, spread: 0.05, pierce: 0, col: '#ffb43a' },
  { name: 'Plasma',  rate: 6,   dmg: 3.2, pellets: 2, spread: 0.03, pierce: 1, col: '#7df3ff' },
  { name: 'Railgun', rate: 2.4, dmg: 13,  pellets: 1, spread: 0,    pierce: 4, col: '#d9a6ff' },
  { name: 'Laser',   rate: 12,  dmg: 1.9, pellets: 3, spread: 0.02, pierce: 2, col: '#ff6ad5' }
];

// Gate modifiers. Values rolled in [min,max]; bad gates are negative; shooting a gate adds perHit per bullet.
const GATES = {
  dmg:    { label: 'DAMAGE',    min: 5,  max: 15, perHit: 0.25, suffix: '%',   w: 1.2 },
  rate:   { label: 'FIRE RATE', min: 5,  max: 12, perHit: 0.25, suffix: '%',   w: 1 },
  range:  { label: 'RANGE',     min: 3,  max: 6,  perHit: 0.15, suffix: '',    w: 0.5 },
  multi:  { label: 'MULTISHOT', min: 1,  max: 1,  perHit: 0.02, suffix: '',    w: 0.4, cap: 1 },
  pierce: { label: 'PIERCE',    min: 1,  max: 1,  perHit: 0.02, suffix: '',    w: 0.3, cap: 1 },
  heal:   { label: 'HEAL',      min: 2,  max: 4,  perHit: 0.1,  suffix: ' HP', w: 0.6 }
};

// Permanent upgrades bought with coins between runs. Coins are whole numbers: a basic region-1 kill drops 1.
const UPGRADES = [
  { k: 'dmg',    name: 'Damage',      max: 200, base: 575, eff: l => 1.1 ** l,  txt: l => '×' + (1.1 ** l).toFixed(2) + ' damage' },
  { k: 'rate',   name: 'Fire rate',   max: 30,  base: 715, eff: l => 1 + 0.05 * l, txt: l => '+' + (5 * l) + '% fire rate' },
  { k: 'hp',     name: 'Max health',  max: 30,  base: 860, eff: l => l,         txt: l => '+' + l + ' HP' },
  { k: 'crit',   name: 'Crit chance', max: 25,  base: 1150, eff: l => 0.02 * l,  txt: l => (2 * l) + '% crit' },
  { k: 'range',  name: 'Range',       max: 15,  base: 430, eff: l => 1 + 0.04 * l, txt: l => '+' + (4 * l) + '% range' },
  { k: 'coin',   name: 'Coin gain',   max: 25,  base: 1150, eff: l => 1 + 0.08 * l, txt: l => '+' + (8 * l) + '% coins' },
  { k: 'dodge',  name: 'Dodge',       max: 15,  base: 1700, eff: l => 0.02 * l,  txt: l => (2 * l) + '% dodge' },
  { k: 'armory', name: 'Armory',      max: 7,   base: 7150, growth: 3.2, eff: l => l, txt: l => 'Start with ' + WEAPONS[Math.min(l, WEAPONS.length - 1)].name },
  { k: 'shield', name: 'Start shields', max: 3, base: 11400, growth: 4,   eff: l => l, txt: l => l + ' shield' + (l === 1 ? '' : 's') + ' per run' }
];
const UPG = Object.fromEntries(UPGRADES.map(u => [u.k, u]));
