// ============================================================
//  REGIONS â€” one long road. Each region has its own palette, scenery,
//  enemy roster, hazards, ambient effects, mini-boss and boss.
//  After region 12 the road loops back with every region harder (Loop 2, 3, ...).
//
//  Enemy fields: n name Â· b behaviour (walk run zig shoot leap boom heal) Â· s shape
//    (human blob beast mech orb crawler worm) Â· c colour Â· a accent Â· hp (Ã— region HP scale)
//    sp speed Â· r radius Â· h height Â· d contact damage Â· co coins Â· w spawn weight (0 = only spawned
//    by splitting / summons) Â· ar armour Â· sk/sn split into sn Ã— sk on death Â· si shot interval
//    hold distance shooters keep · region hpMul smooths difficulty spikes between regions · hordeMul scales that region's horde stat check (calibrated by the balance sim to ~70% clears) Â· ns shots before charging Â· fly hovering
//  Hazard kinds: spikes Â· wall (gap) Â· pool (fx dot | slow | slip) Â· roller Â· mine Â· laser Â· turret Â· geyser
//  Ambient: rain {every, c, n} (telegraphed impacts) Â· wind {force} Â· fog (view distance)
//  Boss attacks [type, cooldown, params]: fan burst summon slam bombs laser rain shield charge
// ============================================================
const REGIONS = [
  {
    name: 'Green Valley', hordeMul: 0.6, sky: 'hills', prop: 'tree',
    pal: { sky1: '#2aa6e8', sky2: '#c9ecff', hill: '#7ca242', grass: '#6a9440', grass2: '#62893b', road: '#d2cbbd', road2: '#c5bdae', curbA: '#e8473f', curbB: '#f5f5f5', prop: '#2f7d32', prop2: '#7a4a22' },
    enemies: {
      grunt: { n: 'Grunt', b: 'walk', s: 'human', c: '#e2463b', hp: 1, w: 5 },
      scout: { n: 'Scout', b: 'run', s: 'human', c: '#f08a24', hp: 0.6, r: 0.3, h: 1.2, w: 2 },
      brute: { n: 'Brute', b: 'walk', s: 'human', c: '#8b2f2f', hp: 6, sp: 0.55, r: 0.55, h: 2, d: 2, co: 4, w: 0.6 }
    },
    hazards: [
      { k: 'spikes', n: 'Spike strip', w: 2, c: '#8a8a8a', style: 'spike' },
      { k: 'wall', n: 'Log barricade', w: 1.5, c: '#8a5a2b' },
      { k: 'roller', n: 'Rolling log', w: 1, c: '#7a4a22', st: 'log', v: 7 }
    ],
    amb: {},
    look: { props: ['tree', 'haybales', 'tree'], haze: '#e8a078', hazeA: 0.6, glow: '#ff9a4a', embers: '#ffb050', dust: '#b8a084', shade: 0.7, grade: '#d8c0c8', facadeX: 4.6, facadeH: 3.8 },
    mini: { n: 'Big Gruff', s: 'human', c: '#9b2c2c', h: 3, r: 1, hp: 35, atk: [['slam', 5], ['fan', 3, { n: 3 }]] },
    boss: { n: 'Warlord Gor', s: 'human', c: '#6d1c1c', a: '#e8e2d0', h: 3.6, r: 1.2, hp: 100, feat: ['horns'],
      atk: [['fan', 2.6, { n: 5 }], ['summon', 8, { k: 'grunt', n: 5 }], ['charge', 9]], p2: { add: [['slam', 6]] } }
  },
  {
    name: 'Dust Canyon', hordeMul: 1.7, sky: 'dunes', prop: 'cactus',
    pal: { sky1: '#91ceed', sky2: '#fde2b8', hill: '#cdad93', grass: '#ddab67', grass2: '#cd9f5f', road: '#c99a66', road2: '#bf8f5c', curbA: '#8a4b2a', curbB: '#f1d9b0', prop: '#4f8a3a', prop2: '#9a6a3a' },
    enemies: {
      bandit: { n: 'Bandit', b: 'shoot', s: 'human', c: '#a0522d', a: '#3a2a1a', hp: 1.3, si: 1.8, hold: 15, ns: 4, w: 3, co: 2 },
      coyote: { n: 'Coyote', b: 'run', s: 'beast', c: '#c08a4a', hp: 0.8, sp: 1.2, r: 0.36, h: 1, w: 3 },
      cactoid: { n: 'Cactoid', b: 'walk', s: 'blob', c: '#4f9a3a', a: '#f0e0a0', hp: 3, sp: 0.6, r: 0.45, h: 1.3, w: 1.2, co: 2, feat: ['spikes'] }
    },
    hazards: [
      { k: 'roller', n: 'Tumbling boulder', w: 1.6, c: '#9a7a5a', st: 'boulder', v: 8 },
      { k: 'spikes', n: 'Cactus patch', w: 1.6, c: '#4f9a3a', style: 'cactus' },
      { k: 'pool', n: 'Quicksand', w: 1.2, c: 'rgba(150,110,60,.75)', fx: 'slow' }
    ],
    amb: {},
    look: { props: ['cactus', 'rocks', 'cactus'], haze: '#c87a56', hazeA: 0.65, glow: '#ff9040', embers: '#ffc070', dust: '#c89a6a', shade: 0.7, grade: '#e0c4bc', facadeX: 4.6, facadeH: 4.0 },
    mini: { n: 'Bandit Chief', s: 'human', c: '#7a3a1a', a: '#2a1a0a', h: 3, r: 1, hp: 40, atk: [['burst', 3, { n: 6 }], ['summon', 7, { k: 'bandit', n: 3 }]] },
    boss: { n: 'Sand Wyrm', s: 'worm', c: '#c28a52', a: '#6a3a1a', h: 4.2, r: 1.3, hp: 110,
      atk: [['bombs', 4, { n: 5 }], ['slam', 5], ['fan', 3, { n: 7 }]], p2: { add: [['summon', 7, { k: 'coyote', n: 5 }]] } }
  },
  {
    name: 'Frozen Pass', hordeMul: 1.8, sky: 'peaks', prop: 'pine',
    pal: { sky1: '#98c2e2', sky2: '#e8f3ff', hill: '#bccfdc', grass: '#ebf3fb', grass2: '#dae1e9', road: '#b8c4d0', road2: '#adb9c6', curbA: '#4a7fc1', curbB: '#ffffff', prop: '#2e5a4a', prop2: '#ffffff' },
    enemies: {
      imp: { n: 'Ice Imp', b: 'zig', s: 'human', c: '#5fc8ff', a: '#e8f8ff', hp: 0.9, r: 0.3, h: 1.1, w: 3 },
      yeti: { n: 'Yeti', b: 'walk', s: 'beast', c: '#f2f6fa', a: '#6a8aa8', hp: 5, sp: 0.6, r: 0.6, h: 1.8, d: 2, co: 4, w: 1 },
      sniper: { n: 'Snow Sniper', b: 'shoot', s: 'human', c: '#dfe8f2', a: '#3a5a7a', hp: 1.2, si: 2.2, hold: 18, ns: 3, w: 2, co: 2, pc: '#9fe8ff' }
    },
    hazards: [
      { k: 'pool', n: 'Black ice', w: 1.8, c: 'rgba(170,220,255,.7)', fx: 'slip' },
      { k: 'wall', n: 'Ice wall', w: 1.3, c: '#9fd4f5' },
      { k: 'spikes', n: 'Ice spikes', w: 1, c: '#bfe6ff', style: 'crystal' }
    ],
    amb: { rain: { n: 'Falling icicles', every: 3.2, c: '#bfe6ff' } },
    look: { props: ['pine', 'iceblock', 'pine'], haze: '#6a80aa', hazeA: 0.6, glow: '#ffb27a', embers: '#e8f4ff', dust: '#dfe8f2', shade: 0.7, grade: '#c8d2e6', facadeX: 4.6, facadeH: 4.0 },
    mini: { n: 'Alpha Yeti', s: 'beast', c: '#e8eef5', a: '#4a6a8a', h: 3, r: 1.2, hp: 45, atk: [['charge', 6], ['slam', 4.5]] },
    boss: { n: 'Frost Colossus', s: 'mech', c: '#7fb8e8', a: '#e8f8ff', h: 4.2, r: 1.3, hp: 120, feat: ['spikes'],
      atk: [['slam', 4], ['rain', 6, { n: 10 }], ['fan', 3, { n: 6 }]], p2: { add: [['laser', 6]] } }
  },
  {
    name: 'Toxic Swamp', hordeMul: 1, sky: 'trees', prop: 'reed',
    pal: { sky1: '#8e8d43', sky2: '#b6c48a', hill: '#8d935b', grass: '#546227', grass2: '#4e5b24', road: '#6f6a4f', road2: '#666148', curbA: '#9bdc3c', curbB: '#2f3a22', prop: '#6a7a3a', prop2: '#3a4a22' },
    enemies: {
      zombie: { n: 'Bog Zombie', b: 'walk', s: 'human', c: '#6f8f4a', a: '#2a3a1a', hp: 2, sp: 0.7, w: 4 },
      pod: { n: 'Spore Pod', b: 'walk', s: 'blob', c: '#b6d84a', a: '#5a2a6a', hp: 2.5, sp: 0.5, r: 0.5, h: 1.2, w: 1.5, co: 2, sk: 'sporeling', sn: 3 },
      sporeling: { n: 'Sporeling', b: 'run', s: 'blob', c: '#d8f06a', hp: 0.5, sp: 1, r: 0.25, h: 0.7, w: 0 },
      leech: { n: 'Leech', b: 'run', s: 'crawler', c: '#3a2a3a', a: '#c84a6a', hp: 0.8, sp: 1.2, r: 0.32, h: 0.7, w: 2 }
    },
    hazards: [
      { k: 'pool', n: 'Acid bog', w: 2, c: 'rgba(150,230,60,.65)', fx: 'dot' },
      { k: 'mine', n: 'Gas pod', w: 1.4, c: '#a6c83a' },
      { k: 'spikes', n: 'Thorn bramble', w: 1, c: '#4a3a22', style: 'thorn' }
    ],
    amb: {},
    look: { props: ['reed', 'shroom', 'reed'], haze: '#5e6240', hazeA: 0.62, glow: '#c8ec5a', embers: '#c8f060', dust: '#7a7050', shade: 0.65, grade: '#dce4c4', facadeX: 4.6, facadeH: 4.0 },
    mini: { n: 'Bog Hulk', s: 'blob', c: '#5a7a3a', a: '#c8e06a', h: 3, r: 1.2, hp: 50, atk: [['summon', 6, { k: 'sporeling', n: 6 }], ['bombs', 4, { n: 4 }]] },
    boss: { n: 'Mother Spore', s: 'blob', c: '#9ac83a', a: '#6a2a7a', h: 4.4, r: 1.5, hp: 130, feat: ['eyes3'],
      atk: [['summon', 6, { k: 'pod', n: 3 }], ['bombs', 3.5, { n: 6 }], ['shield', 10], ['fan', 3, { n: 5 }]], p2: { add: [['rain', 6, { n: 10 }]] } }
  },
  {
    name: 'Volcano', hordeMul: 6.4, sky: 'peaks', hpMul: 0.9, prop: 'rock', glow: true,
    pal: { sky1: '#2d1a16', sky2: '#c2532a', hill: '#2d1e1a', grass: '#34241d', grass2: '#30211a', road: '#5a4a45', road2: '#51423e', curbA: '#ff6a1a', curbB: '#2a1a18', prop: '#1e1412', prop2: '#ff6a1a' },
    enemies: {
      imp: { n: 'Magma Imp', b: 'boom', s: 'human', c: '#ff7a2a', a: '#ffd04a', hp: 1, r: 0.3, h: 1.1, w: 3 },
      hound: { n: 'Ember Hound', b: 'run', s: 'beast', c: '#c83a1a', a: '#ffb02e', hp: 1.2, sp: 1.3, r: 0.38, h: 1, w: 3 },
      golem: { n: 'Obsidian Golem', b: 'walk', s: 'mech', c: '#2a2026', a: '#ff6a1a', hp: 7, sp: 0.5, r: 0.6, h: 2, d: 2, co: 5, ar: 1, w: 1 }
    },
    hazards: [
      { k: 'pool', n: 'Lava pool', w: 1.8, c: 'rgba(255,100,20,.8)', fx: 'dot' },
      { k: 'geyser', n: 'Fire geyser', w: 1.6, c: '#ff8a1a' }
    ],
    amb: { rain: { n: 'Meteors', every: 2.6, c: '#ff7a1a' } },
    look: { props: ['embertree', 'rock', 'rock', 'embertree', 'rock'], haze: '#c8503a', hazeA: 0.45, glow: '#ff6a1a', embers: '#ff8a2a', dust: '#4a3a34', shade: 0.75, grade: '#e0b8b0', facadeX: 4.6, facadeH: 4.2 },
    mini: { n: 'Cinder Golem', s: 'mech', c: '#3a2a2a', a: '#ff8a2a', h: 3.2, r: 1.1, hp: 55, atk: [['slam', 4], ['fan', 2.8, { n: 5 }]] },
    boss: { n: 'Inferno Titan', s: 'human', c: '#5a1a0a', a: '#ffb02e', h: 4.4, r: 1.3, hp: 140, feat: ['horns', 'glow'],
      atk: [['rain', 5, { n: 12 }], ['laser', 5], ['slam', 4], ['summon', 8, { k: 'imp', n: 5 }]], p2: { cdMul: 0.7 } }
  },
  {
    name: 'Neon City', hordeMul: 1.6, sky: 'city', hpMul: 1.3, prop: 'lamp', stars: true,
    pal: { sky1: '#211b53', sky2: '#4b1f6b', hill: '#545799', grass: '#1b172d', grass2: '#191529', road: '#2c2a3d', road2: '#272536', curbA: '#ff2bd6', curbB: '#2bf0ff', prop: '#3a3a5a', prop2: '#2bf0ff' },
    enemies: {
      thug: { n: 'Street Thug', b: 'walk', s: 'human', c: '#a84aff', a: '#1a1a2a', hp: 1.5, w: 4 },
      drone: { n: 'Drone', b: 'shoot', s: 'orb', c: '#2bf0ff', a: '#ff2bd6', hp: 1, si: 1.5, hold: 13, ns: 5, fly: true, r: 0.35, w: 2.2, co: 2, pc: '#ff2bd6' },
      riot: { n: 'Riot Cop', b: 'walk', s: 'human', c: '#2a4aa8', a: '#9ab8ff', hp: 4, sp: 0.7, r: 0.45, h: 1.6, ar: 1, co: 3, w: 1.2, feat: ['shield'] }
    },
    hazards: [
      { k: 'laser', n: 'Security laser', w: 1.8, c: '#ff2b6a' },
      { k: 'turret', n: 'Sentry gun', w: 1.4, c: '#5a5a7a' },
      { k: 'roller', n: 'Runaway car', w: 1, c: '#ff2bd6', st: 'car', v: 11 }
    ],
    amb: {},
    look: { props: ['lamp', 'vending', 'lamp', 'lamp'], haze: '#7a3aa8', hazeA: 0.45, glow: '#ff2bd6', embers: '#2bf0ff', dust: '#3a3550', shade: 0.72, grade: '#c8c0e8', facadeX: 4.6, facadeH: 4.2 },
    mini: { n: 'Riot Captain', s: 'human', c: '#1a3a98', a: '#ffd23a', h: 3.2, r: 1.1, hp: 60, feat: ['shield'], atk: [['burst', 3, { n: 8 }], ['shield', 8]] },
    boss: { n: 'Mech Enforcer', s: 'mech', c: '#3a3a5a', a: '#2bf0ff', h: 4.4, r: 1.4, hp: 150,
      atk: [['burst', 2.6, { n: 10 }], ['laser', 5], ['summon', 8, { k: 'drone', n: 4 }], ['charge', 9]], p2: { add: [['rain', 6, { n: 10 }]], cdMul: 0.8 } }
  },
  {
    name: 'Haunted Woods', hordeMul: 0.6, sky: 'trees', hpMul: 1.25, prop: 'grave',
    pal: { sky1: '#11334a', sky2: '#5d6b7d', hill: '#446c7d', grass: '#2d453f', grass2: '#29403a', road: '#4a4640', road2: '#423e39', curbA: '#6b5a8a', curbB: '#a9a39a', prop: '#8a8a8a', prop2: '#2a2a2a' },
    enemies: {
      ghoul: { n: 'Ghoul', b: 'leap', s: 'human', c: '#8a9a7a', a: '#3a2a3a', hp: 2, w: 3 },
      wisp: { n: 'Wisp', b: 'zig', s: 'orb', c: '#bfffe8', a: '#3affb0', hp: 0.8, sp: 1.3, r: 0.3, fly: true, w: 3 },
      banshee: { n: 'Banshee', b: 'shoot', s: 'human', c: '#e0e6f0', a: '#8a6aa8', hp: 1.6, si: 1.6, hold: 15, ns: 4, fly: true, w: 1.6, co: 2, pc: '#c8a8ff' }
    },
    hazards: [
      { k: 'pool', n: 'Grasping roots', w: 1.6, c: 'rgba(70,50,30,.85)', fx: 'slow' },
      { k: 'wall', n: 'Tombstone row', w: 1.5, c: '#7a7a7a' },
      { k: 'spikes', n: 'Bone pile', w: 1, c: '#e8e2d0', style: 'bone' }
    ],
    amb: { fog: 42 },
    look: { props: ['gnarltree', 'grave', 'grave', 'gnarltree', 'grave'], haze: '#3e5a64', hazeA: 0.35, glow: '#5affc8', embers: '#9affd8', dust: '#3a3c36', shade: 0.8, grade: '#a8bcc4', facadeX: 4.6, facadeH: 4.4 },
    mini: { n: 'Headless Rider', s: 'beast', c: '#2a2a2a', a: '#ff7a1a', h: 3, r: 1.1, hp: 65, atk: [['charge', 5], ['fan', 3, { n: 5 }]] },
    boss: { n: 'Hollow King', s: 'human', c: '#2a2236', a: '#ffd23a', h: 4.4, r: 1.3, hp: 160, feat: ['crown'],
      atk: [['shield', 9], ['summon', 6, { k: 'ghoul', n: 5 }], ['fan', 2.6, { n: 7 }], ['laser', 6]], p2: { add: [['bombs', 4, { n: 6 }]] } }
  },
  {
    name: 'Crystal Caverns', hordeMul: 0.75, sky: 'crystals', prop: 'crystal', stars: true,
    pal: { sky1: '#050514', sky2: '#3b2f6b', hill: '#566c9c', grass: '#292443', grass2: '#26213e', road: '#4a4566', road2: '#433e5d', curbA: '#9be8ff', curbB: '#d27bff', prop: '#9be8ff', prop2: '#d27bff' },
    enemies: {
      crawler: { n: 'Crystal Crawler', b: 'walk', s: 'crawler', c: '#7a5ac8', a: '#9be8ff', hp: 3, sp: 0.8, r: 0.45, h: 0.9, ar: 1, co: 2, w: 2.5 },
      bat: { n: 'Shard Bat', b: 'zig', s: 'orb', c: '#d27bff', a: '#ffffff', hp: 0.9, sp: 1.6, r: 0.28, fly: true, w: 3 },
      geode: { n: 'Geode', b: 'walk', s: 'blob', c: '#6a5a7a', a: '#9be8ff', hp: 4, sp: 0.6, r: 0.5, h: 1.2, co: 3, w: 1.2, sk: 'shard', sn: 3 },
      shard: { n: 'Shardling', b: 'run', s: 'crawler', c: '#9be8ff', hp: 0.7, sp: 1.1, r: 0.25, h: 0.5, w: 0 }
    },
    hazards: [
      { k: 'wall', n: 'Crystal spires', w: 1.6, c: '#9be8ff' },
      { k: 'laser', n: 'Prism beam', w: 1.4, c: '#d27bff' },
      { k: 'spikes', n: 'Shard field', w: 1, c: '#bfa6ff', style: 'crystal' }
    ],
    amb: { rain: { n: 'Stalactites', every: 3, c: '#bfa6ff' } },
    look: { props: ['crystal', 'crystal'], haze: '#4a3c8c', hazeA: 0.45, glow: '#6fd0ff', embers: '#9be8ff', dust: '#5a5078', shade: 0.78, grade: '#bcb4e4', facadeX: 4.6, facadeH: 4.0 },
    mini: { n: 'Geode Brute', s: 'blob', c: '#5a4a6a', a: '#9be8ff', h: 3, r: 1.2, hp: 70, feat: ['spikes'], atk: [['slam', 4], ['summon', 7, { k: 'shard', n: 6 }]] },
    boss: { n: 'Prism Queen', s: 'orb', c: '#d27bff', a: '#9be8ff', h: 4.4, r: 1.4, hp: 170, feat: ['crown'],
      atk: [['laser', 3.5], ['fan', 2.4, { n: 9 }], ['shield', 10], ['rain', 6, { n: 12 }]], p2: { cdMul: 0.7, add: [['laser', 4]] } }
  },
  {
    name: 'Storm Coast', hordeMul: 1, sky: 'sea', prop: 'palm',
    pal: { sky1: '#3c4c57', sky2: '#9fb2c2', hill: '#5c6e6c', grass: '#c2b184', grass2: '#b4a47a', road: '#8d8a82', road2: '#838078', curbA: '#ffd23a', curbB: '#2f3a44', prop: '#3a6a3a', prop2: '#7a5a3a' },
    enemies: {
      raider: { n: 'Raider', b: 'walk', s: 'human', c: '#2a5a7a', a: '#e8e2d0', hp: 2, w: 4 },
      gull: { n: 'Storm Gull', b: 'run', s: 'orb', c: '#f2f2f2', a: '#ffb02e', hp: 0.6, sp: 1.5, r: 0.25, fly: true, w: 3 },
      harpooner: { n: 'Harpooner', b: 'shoot', s: 'human', c: '#5a3a2a', a: '#c8c8c8', hp: 2, si: 2, hold: 16, ns: 4, co: 2, w: 1.8 }
    },
    hazards: [
      { k: 'roller', n: 'Driftwood', w: 1.4, c: '#8a6a4a', st: 'log', v: 9 },
      { k: 'pool', n: 'Slick rocks', w: 1.4, c: 'rgba(60,90,110,.7)', fx: 'slip' },
      { k: 'mine', n: 'Sea mine', w: 1.5, c: '#3a3a3a' }
    ],
    amb: { wind: { force: 2.4 } },
    look: { props: ['palm', 'palm'], haze: '#6a6c6a', hazeA: 0.4, glow: '#ffb060', embers: '#d8e6ee', dust: '#a09478', shade: 0.72, grade: '#d4d0d4', facadeX: 4.6, facadeH: 3.6 },
    mini: { n: 'Raider Captain', s: 'human', c: '#1a3a5a', a: '#ffd23a', h: 3.2, r: 1.1, hp: 80, feat: ['crown'], atk: [['burst', 3, { n: 8 }], ['summon', 6, { k: 'raider', n: 5 }]] },
    boss: { n: 'Kraken', s: 'crawler', c: '#7a2a5a', a: '#ffb0d0', h: 3.8, r: 1.6, hp: 190, feat: ['eyes3'],
      atk: [['slam', 3.5], ['summon', 7, { k: 'gull', n: 6 }], ['bombs', 4, { n: 6 }], ['fan', 3, { n: 7 }]], p2: { cdMul: 0.75, add: [['laser', 5]] } }
  },
  {
    name: 'Scrapyard Wastes', hordeMul: 0.9, sky: 'peaks', hpMul: 0.75, prop: 'junk',
    pal: { sky1: '#dc8938', sky2: '#d9b98a', hill: '#ad8457', grass: '#7c6445', grass2: '#735d40', road: '#5e5a55', road2: '#57534e', curbA: '#f2b51b', curbB: '#222222', prop: '#6a6a6a', prop2: '#a84a2a' },
    enemies: {
      bot: { n: 'Scrap Bot', b: 'walk', s: 'mech', c: '#8a8a8a', a: '#f2b51b', hp: 3, sp: 0.8, r: 0.4, h: 1.5, ar: 1, co: 2, w: 3 },
      saw: { n: 'Saw Drone', b: 'run', s: 'orb', c: '#c8c8c8', a: '#ff3a3a', hp: 1, sp: 1.6, r: 0.3, fly: true, w: 3 },
      tank: { n: 'Junk Tank', b: 'shoot', s: 'mech', c: '#6a5a3a', a: '#f2b51b', hp: 8, sp: 0.5, r: 0.65, h: 1.8, si: 1.6, hold: 17, ns: 6, d: 2, ar: 1.5, co: 6, w: 0.8 }
    },
    hazards: [
      { k: 'roller', n: 'Rolling tire', w: 1.5, c: '#1a1a1a', st: 'tire', v: 10 },
      { k: 'mine', n: 'Landmine', w: 1.5, c: '#5a5a3a' },
      { k: 'turret', n: 'Scrap turret', w: 1.3, c: '#7a6a4a' }
    ],
    amb: {},
    look: { props: ['junk', 'junk'], haze: '#c07a40', hazeA: 0.5, glow: '#ff9a3a', embers: '#ffb04a', dust: '#9a7450', shade: 0.72, grade: '#e0c8b8', facadeX: 4.6, facadeH: 3.8 },
    mini: { n: 'Crusher', s: 'mech', c: '#7a7a7a', a: '#ff3a3a', h: 3.4, r: 1.2, hp: 90, atk: [['charge', 5], ['slam', 4]] },
    boss: { n: 'Junk Juggernaut', s: 'mech', c: '#5a4a3a', a: '#f2b51b', h: 4.6, r: 1.5, hp: 210, feat: ['spikes'],
      atk: [['charge', 7], ['bombs', 3.5, { n: 7 }], ['burst', 2.6, { n: 10 }], ['summon', 8, { k: 'saw', n: 5 }]], p2: { cdMul: 0.7 } }
  },
  {
    name: 'Sky Fortress', hordeMul: 2, sky: 'clouds', hpMul: 0.9, prop: 'pylon',
    pal: { sky1: '#1dbaf3', sky2: '#bfe3ff', hill: '#c6dde7', grass: '#96acc2', grass2: '#8b9fb4', road: '#6c7a8a', road2: '#647282', curbA: '#ffcc33', curbB: '#2b3440', prop: '#4a5a6a', prop2: '#ffcc33' },
    enemies: {
      trooper: { n: 'Sky Trooper', b: 'shoot', s: 'human', c: '#d8dde6', a: '#2a6fd6', hp: 2, si: 1.4, hold: 15, ns: 5, co: 2, w: 3 },
      jet: { n: 'Jetpacker', b: 'leap', s: 'human', c: '#ff9a2a', a: '#3a3a3a', hp: 1.8, sp: 1.2, w: 3 },
      knight: { n: 'Shield Knight', b: 'walk', s: 'human', c: '#c8ccd8', a: '#ffcc33', hp: 7, sp: 0.6, r: 0.55, h: 1.9, ar: 1.5, d: 2, co: 5, w: 1, feat: ['shield'] }
    },
    hazards: [
      { k: 'laser', n: 'Arc fence', w: 1.6, c: '#5ad0ff' },
      { k: 'turret', n: 'Flak turret', w: 1.6, c: '#4a5a6a' },
      { k: 'wall', n: 'Bulkhead', w: 1.4, c: '#8a9aaa' }
    ],
    amb: { wind: { force: 2 }, rain: { n: 'Bombardment', every: 3.4, c: '#ff5a3a' } },
    look: { props: ['pylon', 'crates', 'pylon'], haze: '#e8c49a', hazeA: 0.5, glow: '#ffc860', embers: '#ffd27a', dust: '#9aa6b6', shade: 0.65, grade: '#d8d4e0', facadeX: 4.6, facadeH: 3.8 },
    mini: { n: 'Sky Marshal', s: 'human', c: '#2a4a8a', a: '#ffcc33', h: 3.2, r: 1.1, hp: 100, feat: ['crown'], atk: [['burst', 2.6, { n: 8 }], ['laser', 5]] },
    boss: { n: 'Admiral Vex', s: 'mech', c: '#3a4a6a', a: '#ffcc33', h: 4.6, r: 1.5, hp: 230, feat: ['crown'],
      atk: [['rain', 4.5, { n: 12 }], ['laser', 4], ['burst', 2.4, { n: 12 }], ['summon', 8, { k: 'trooper', n: 4 }], ['shield', 12]], p2: { cdMul: 0.7 } }
  },
  {
    name: 'The Void', hordeMul: 1.4, sky: 'void', prop: 'spire', stars: true,
    pal: { sky1: '#100826', sky2: '#2a0f3d', hill: '#4e2c6b', grass: '#130b26', grass2: '#110a23', road: '#231a33', road2: '#1e162c', curbA: '#b04bff', curbB: '#120a1c', prop: '#2a1240', prop2: '#b04bff' },
    enemies: {
      spawn: { n: 'Void Spawn', b: 'walk', s: 'blob', c: '#3a1a5a', a: '#b04bff', hp: 3, sp: 0.8, r: 0.45, h: 1.2, co: 2, w: 2.5, sk: 'shade', sn: 2 },
      shade: { n: 'Shade', b: 'zig', s: 'human', c: '#1a1024', a: '#ff4bd8', hp: 1.2, sp: 1.6, r: 0.3, w: 3 },
      horror: { n: 'Horror', b: 'heal', s: 'beast', c: '#4a1a3a', a: '#3affb0', hp: 8, sp: 0.5, r: 0.65, h: 2, d: 2, co: 6, ar: 1, w: 0.8, feat: ['eyes3'] }
    },
    hazards: [
      { k: 'pool', n: 'Void rift', w: 1.8, c: 'rgba(150,60,255,.7)', fx: 'dot' },
      { k: 'mine', n: 'Null orb', w: 1.4, c: '#b04bff' },
      { k: 'wall', n: 'Event horizon', w: 1.2, c: '#5a2a8a' },
      { k: 'geyser', n: 'Void flare', w: 1, c: '#d27bff' }
    ],
    amb: { fog: 50, rain: { n: 'Void meteors', every: 2.8, c: '#b04bff' } },
    look: { props: ['spire'], haze: '#8a5ad0', hazeA: 0.55, glow: '#c070ff', embers: '#d27bff', dust: '#6a5a8a', shade: 0.72, grade: '#e0d4f0', facadeX: 4.6, facadeH: 3.8 },
    mini: { n: 'Herald', s: 'orb', c: '#5a2a8a', a: '#ff4bd8', h: 3.4, r: 1.2, hp: 110, atk: [['laser', 3.5], ['fan', 2.6, { n: 8 }]] },
    boss: { n: 'The Devourer', s: 'worm', c: '#2a0f3d', a: '#ff4bd8', h: 5, r: 1.6, hp: 260, feat: ['eyes3', 'glow'],
      atk: [['fan', 2.4, { n: 9 }], ['laser', 4], ['slam', 4], ['bombs', 4, { n: 7 }], ['summon', 8, { k: 'shade', n: 6 }], ['shield', 12]],
      p2: { cdMul: 0.65, add: [['rain', 4, { n: 14 }], ['charge', 7]] } }
  }
];
