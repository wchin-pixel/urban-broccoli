// ============================================================
//  ART — image manifest for the skin. Data only: sw.js imports this file too, so every
//  image listed here is cached for offline play. Any key without an image falls back to shape art.
//
//  Keys:
//    'player'                 the hero, seen from behind      'player:idle'  optional, while stopped
//    'hud:portrait'           square face shot shown next to the HP bar
//    enemy name or key        'Ice Imp' or 'grunt' (the name wins, so two enemies sharing a key can differ)
//    'boss:<Boss name>'       mini-bosses and bosses
//    'barrel:<reward>'        weapon / coins / explode / heal / shield, falling back to 'barrel'
//    'gun:<Weapon name>'      side view, muzzle pointing right. Carried on the hero (and shown on the HUD and crates);
//                             len = real length where a person is 1.3 tall, grip = [x, y] fraction held
//    player `mounts`          where the current gun is carried: [0] always, [1..3] for DUAL / TRIPLE / QUAD. at [x, y] as
//                             fractions of the hero image, rot (radians, 0 = muzzle right), scale, flip, pivot (default grip).
//                             `holsters` replaces `mounts` for short guns (len < 0.5)
//    player `anchor`          x fraction of the hero image that stands on the player's position
//    player `muzzle`          [x, y] fraction where shots and the muzzle flash leave the gun she is holding
//    'coin'                   spinning coin pickup
//    'wall' / 'wall:<Region>' road barrier block, repeated across `wall` hazards
//    'prop:<prop type>'       roadside props (tree, cactus, pine, ...)
//    'sky:<Region name>'      painted backdrop; its bottom edge sits on the horizon
//    'road:<Region name>'     ground texture, tiles vertically; its width spans the road plus a small shoulder
//    'verge:<Region name>'    square tile for the ground beside the road
//    'facade:<Region name>:N' roadside building fronts (N = 1, 2, 3...), drawn as walls running along the road
//  Value: a URL, or { src, frames, fps } for a horizontal strip of equal-width animation frames.
//  Sprites are drawn bottom-centred at the entity's height, so trim them to the feet (tools/cutout.py).
// ============================================================
const GUN = (f, len, grip) => ({ src: 'art/guns/' + f + '.webp', len, grip });
const SPRITES = {
  player: { src: 'art/hero/run.webp', anchor: 0.62, muzzle: [0.87, 0.03],
    mounts: [                                                             // long guns: slung across her back, then hip holsters
      { at: [0.7, 0.3], rot: -0.95, pivot: [0.5, 0.5] },
      { at: [0.7, 0.32], rot: -2.2, flip: true, pivot: [0.5, 0.5] },      // DUAL: crossed over the first
      { at: [0.62, 0.47], rot: 1.75, scale: 0.6 },                        // TRIPLE: left hip, muzzle down
      { at: [0.86, 0.44], rot: 1.4, scale: 0.6, flip: true }              // QUAD: right hip
    ],
    holsters: [                                                           // pistol and SMG: hips first, then the back
      { at: [0.62, 0.47], rot: 1.75, scale: 0.85 },
      { at: [0.86, 0.44], rot: 1.4, scale: 0.85, flip: true },
      { at: [0.7, 0.3], rot: -0.95, pivot: [0.5, 0.5] },
      { at: [0.7, 0.32], rot: -2.2, flip: true, pivot: [0.5, 0.5] }
    ] },
  'gun:Pistol': GUN('pistol', 0.32, [0.3, 0.7]),
  'gun:SMG': GUN('smg', 0.42, [0.35, 0.65]),
  'gun:Shotgun': GUN('shotgun', 0.7, [0.35, 0.6]),
  'gun:Rifle': GUN('rifle', 0.75, [0.4, 0.6]),
  'gun:Minigun': GUN('minigun', 0.78, [0.35, 0.6]),
  'gun:Plasma': GUN('plasma', 0.62, [0.35, 0.6]),
  'gun:Railgun': GUN('railgun', 0.82, [0.35, 0.6]),
  'gun:Laser': GUN('laser', 0.7, [0.35, 0.6]),
  'hud:portrait': 'art/hero/portrait.webp',
  coin: 'art/pickups/coin.webp',
  wall: 'art/pickups/barrier.webp',
  // Green Valley
  'sky:Green Valley': 'art/green-valley/sky.webp',
  'road:Green Valley': 'art/green-valley/road.webp',
  'verge:Green Valley': 'art/green-valley/verge.webp',
  'facade:Green Valley:1': 'art/green-valley/facade-wall.webp',
  'facade:Green Valley:2': 'art/green-valley/facade-barn.webp',
  'facade:Green Valley:3': 'art/green-valley/facade-ruin.webp',
  'prop:tree': 'art/green-valley/tree.webp',
  'prop:haybales': 'art/green-valley/haybales.webp',
  grunt: 'art/green-valley/grunt.webp',
  scout: 'art/green-valley/scout.webp',
  brute: 'art/green-valley/brute.webp',
  'boss:Big Gruff': 'art/green-valley/big-gruff.webp',
  'boss:Warlord Gor': 'art/green-valley/warlord-gor.webp',
  // Dust Canyon
  'sky:Dust Canyon': 'art/dust-canyon/sky.webp',
  'road:Dust Canyon': 'art/dust-canyon/road.webp',
  'verge:Dust Canyon': 'art/dust-canyon/verge.webp',
  'facade:Dust Canyon:1': 'art/dust-canyon/facade-1.webp',
  'facade:Dust Canyon:2': 'art/dust-canyon/facade-2.webp',
  'facade:Dust Canyon:3': 'art/dust-canyon/facade-3.webp',
  'prop:cactus': 'art/dust-canyon/cactus.webp',
  'prop:rocks': 'art/dust-canyon/rocks.webp',
  'Bandit': 'art/dust-canyon/bandit.webp',
  'Coyote': 'art/dust-canyon/coyote.webp',
  'Cactoid': 'art/dust-canyon/cactoid.webp',
  'boss:Bandit Chief': 'art/dust-canyon/bandit-chief.webp',
  'boss:Sand Wyrm': 'art/dust-canyon/sand-wyrm.webp',
  // Frozen Pass
  'sky:Frozen Pass': 'art/frozen-pass/sky.webp',
  'road:Frozen Pass': 'art/frozen-pass/road.webp',
  'verge:Frozen Pass': 'art/frozen-pass/verge.webp',
  'facade:Frozen Pass:1': 'art/frozen-pass/facade-1.webp',
  'facade:Frozen Pass:2': 'art/frozen-pass/facade-2.webp',
  'facade:Frozen Pass:3': 'art/frozen-pass/facade-3.webp',
  'prop:pine': 'art/frozen-pass/pine.webp',
  'prop:iceblock': 'art/frozen-pass/iceblock.webp',
  'Ice Imp': 'art/frozen-pass/imp.webp',
  'Yeti': 'art/frozen-pass/yeti.webp',
  'Snow Sniper': 'art/frozen-pass/sniper.webp',
  'boss:Alpha Yeti': 'art/frozen-pass/alpha-yeti.webp',
  'boss:Frost Colossus': 'art/frozen-pass/frost-colossus.webp',
  // Toxic Swamp
  'sky:Toxic Swamp': 'art/toxic-swamp/sky.webp',
  'road:Toxic Swamp': 'art/toxic-swamp/road.webp',
  'verge:Toxic Swamp': 'art/toxic-swamp/verge.webp',
  'facade:Toxic Swamp:1': 'art/toxic-swamp/facade-1.webp',
  'facade:Toxic Swamp:2': 'art/toxic-swamp/facade-2.webp',
  'facade:Toxic Swamp:3': 'art/toxic-swamp/facade-3.webp',
  'prop:reed': 'art/toxic-swamp/reed.webp',
  'prop:shroom': 'art/toxic-swamp/shroom.webp',
  'Bog Zombie': 'art/toxic-swamp/zombie.webp',
  'Spore Pod': 'art/toxic-swamp/pod.webp',
  'Sporeling': 'art/toxic-swamp/sporeling.webp',
  'Leech': 'art/toxic-swamp/leech.webp',
  'boss:Bog Hulk': 'art/toxic-swamp/bog-hulk.webp',
  'boss:Mother Spore': 'art/toxic-swamp/mother-spore.webp',
  // Volcano
  'sky:Volcano': 'art/volcano/sky.webp',
  'road:Volcano': 'art/volcano/road.webp',
  'verge:Volcano': 'art/volcano/verge.webp',
  'facade:Volcano:1': 'art/volcano/facade-1.webp',
  'facade:Volcano:2': 'art/volcano/facade-2.webp',
  'facade:Volcano:3': 'art/volcano/facade-3.webp',
  'prop:rock': 'art/volcano/rock.webp',
  'prop:embertree': 'art/volcano/embertree.webp',
  'Magma Imp': 'art/volcano/imp.webp',
  'Ember Hound': 'art/volcano/hound.webp',
  'Obsidian Golem': 'art/volcano/golem.webp',
  'boss:Cinder Golem': 'art/volcano/cinder-golem.webp',
  'boss:Inferno Titan': 'art/volcano/inferno-titan.webp',
  // Neon City
  'sky:Neon City': 'art/neon-city/sky.webp',
  'road:Neon City': 'art/neon-city/road.webp',
  'verge:Neon City': 'art/neon-city/verge.webp',
  'facade:Neon City:1': 'art/neon-city/facade-1.webp',
  'facade:Neon City:2': 'art/neon-city/facade-2.webp',
  'facade:Neon City:3': 'art/neon-city/facade-3.webp',
  'prop:lamp': 'art/neon-city/lamp.webp',
  'prop:vending': 'art/neon-city/vending.webp',
  'Street Thug': 'art/neon-city/thug.webp',
  'Drone': 'art/neon-city/drone.webp',
  'Riot Cop': 'art/neon-city/riot.webp',
  'boss:Riot Captain': 'art/neon-city/riot-captain.webp',
  'boss:Mech Enforcer': 'art/neon-city/mech-enforcer.webp',
  // Haunted Woods
  'sky:Haunted Woods': 'art/haunted-woods/sky.webp',
  'road:Haunted Woods': 'art/haunted-woods/road.webp',
  'verge:Haunted Woods': 'art/haunted-woods/verge.webp',
  'facade:Haunted Woods:1': 'art/haunted-woods/facade-1.webp',
  'facade:Haunted Woods:2': 'art/haunted-woods/facade-2.webp',
  'facade:Haunted Woods:3': 'art/haunted-woods/facade-3.webp',
  'prop:grave': 'art/haunted-woods/grave.webp',
  'prop:gnarltree': 'art/haunted-woods/gnarltree.webp',
  'Ghoul': 'art/haunted-woods/ghoul.webp',
  'Wisp': 'art/haunted-woods/wisp.webp',
  'Banshee': 'art/haunted-woods/banshee.webp',
  'boss:Headless Rider': 'art/haunted-woods/headless-rider.webp',
  'boss:Hollow King': 'art/haunted-woods/hollow-king.webp',
  // Crystal Caverns
  'sky:Crystal Caverns': 'art/crystal-caverns/sky.webp',
  'road:Crystal Caverns': 'art/crystal-caverns/road.webp',
  'verge:Crystal Caverns': 'art/crystal-caverns/verge.webp',
  'facade:Crystal Caverns:1': 'art/crystal-caverns/facade-1.webp',
  'facade:Crystal Caverns:2': 'art/crystal-caverns/facade-2.webp',
  'facade:Crystal Caverns:3': 'art/crystal-caverns/facade-3.webp',
  'prop:crystal': 'art/crystal-caverns/crystal.webp',
  'Crystal Crawler': 'art/crystal-caverns/crawler.webp',
  'Shard Bat': 'art/crystal-caverns/bat.webp',
  'Geode': 'art/crystal-caverns/geode.webp',
  'Shardling': 'art/crystal-caverns/shard.webp',
  'boss:Geode Brute': 'art/crystal-caverns/geode-brute.webp',
  'boss:Prism Queen': 'art/crystal-caverns/prism-queen.webp',
  // Storm Coast
  'sky:Storm Coast': 'art/storm-coast/sky.webp',
  'road:Storm Coast': 'art/storm-coast/road.webp',
  'verge:Storm Coast': 'art/storm-coast/verge.webp',
  'facade:Storm Coast:1': 'art/storm-coast/facade-1.webp',
  'facade:Storm Coast:2': 'art/storm-coast/facade-2.webp',
  'facade:Storm Coast:3': 'art/storm-coast/facade-3.webp',
  'prop:palm': 'art/storm-coast/palm.webp',
  'Raider': 'art/storm-coast/raider.webp',
  'Storm Gull': 'art/storm-coast/gull.webp',
  'Harpooner': 'art/storm-coast/harpooner.webp',
  'boss:Raider Captain': 'art/storm-coast/raider-captain.webp',
  'boss:Kraken': 'art/storm-coast/kraken.webp',
  // Scrapyard Wastes
  'sky:Scrapyard Wastes': 'art/scrapyard-wastes/sky.webp',
  'road:Scrapyard Wastes': 'art/scrapyard-wastes/road.webp',
  'verge:Scrapyard Wastes': 'art/scrapyard-wastes/verge.webp',
  'facade:Scrapyard Wastes:1': 'art/scrapyard-wastes/facade-1.webp',
  'facade:Scrapyard Wastes:2': 'art/scrapyard-wastes/facade-2.webp',
  'facade:Scrapyard Wastes:3': 'art/scrapyard-wastes/facade-3.webp',
  'prop:junk': 'art/scrapyard-wastes/junk.webp',
  'Scrap Bot': 'art/scrapyard-wastes/bot.webp',
  'Saw Drone': 'art/scrapyard-wastes/saw.webp',
  'Junk Tank': 'art/scrapyard-wastes/tank.webp',
  'boss:Crusher': 'art/scrapyard-wastes/crusher.webp',
  'boss:Junk Juggernaut': 'art/scrapyard-wastes/junk-juggernaut.webp',
  // Sky Fortress
  'sky:Sky Fortress': 'art/sky-fortress/sky.webp',
  'road:Sky Fortress': 'art/sky-fortress/road.webp',
  'verge:Sky Fortress': 'art/sky-fortress/verge.webp',
  'facade:Sky Fortress:1': 'art/sky-fortress/facade-1.webp',
  'facade:Sky Fortress:2': 'art/sky-fortress/facade-2.webp',
  'facade:Sky Fortress:3': 'art/sky-fortress/facade-3.webp',
  'prop:pylon': 'art/sky-fortress/pylon.webp',
  'prop:crates': 'art/sky-fortress/crates.webp',
  'Sky Trooper': 'art/sky-fortress/trooper.webp',
  'Jetpacker': 'art/sky-fortress/jet.webp',
  'Shield Knight': 'art/sky-fortress/knight.webp',
  'boss:Sky Marshal': 'art/sky-fortress/sky-marshal.webp',
  'boss:Admiral Vex': 'art/sky-fortress/admiral-vex.webp',
  // The Void
  'sky:The Void': 'art/the-void/sky.webp',
  'road:The Void': 'art/the-void/road.webp',
  'verge:The Void': 'art/the-void/verge.webp',
  'facade:The Void:1': 'art/the-void/facade-1.webp',
  'facade:The Void:2': 'art/the-void/facade-2.webp',
  'facade:The Void:3': 'art/the-void/facade-3.webp',
  'prop:spire': 'art/the-void/spire.webp',
  'Void Spawn': 'art/the-void/spawn.webp',
  'Shade': 'art/the-void/shade.webp',
  'Horror': 'art/the-void/horror.webp',
  'boss:Herald': 'art/the-void/herald.webp',
  'boss:The Devourer': 'art/the-void/the-devourer.webp',
  // barrels (every region)
  'barrel:weapon': 'art/pickups/weapon.webp',
  'barrel:coins': 'art/pickups/coins.webp',
  'barrel:explode': 'art/pickups/explode.webp',
  'barrel:heal': 'art/pickups/heal.webp',
  'barrel:shield': 'art/pickups/shield.webp'
};
// Optional sound files: sound name (see SFX in js/audio.js, e.g. 'kill', 'coin', 'bossDown') → URL.
// A listed file replaces the synthesized sound; anything not listed stays synthesized.
const SOUNDS = {};
const ART_FILES = Object.values(SPRITES).map(v => typeof v === 'string' ? v : v.src).concat(Object.values(SOUNDS));
