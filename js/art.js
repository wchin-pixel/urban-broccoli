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
//    'gun:<Weapon name>'      extra guns drawn on the hero when dual-wielding, falling back to 'gun'
//                             (grip: [x, y] fraction of the gun image that sits in the hand)
//    player `mounts`          where those extra guns go, one per dual level: at [x, y] as fractions of the
//                             hero image, optional rot (radians), flip, scale, pivot
//    'prop:<prop type>'       roadside props (tree, cactus, pine, ...)
//    'sky:<Region name>'      painted backdrop; its bottom edge sits on the horizon
//  Value: a URL, or { src, frames, fps } for a horizontal strip of equal-width animation frames.
//  Sprites are drawn bottom-centred at the entity's height, so trim them to the feet (tools/cutout.py).
// ============================================================
const SPRITES = {
  player: { src: 'art/hero/back.webp', mounts: [
    { at: [0.05, 0.47], flip: true },                                         // DUAL: mirrored in the left hand
    { at: [0.68, 0.2], rot: -2.27, scale: 0.8, pivot: [0.45, 0.5] },          // TRIPLE: right shoulder, muzzle forward
    { at: [0.32, 0.2], rot: 2.27, flip: true, scale: 0.8, pivot: [0.45, 0.5] } // QUAD: left shoulder
  ] },
  gun: { src: 'art/hero/gun.webp', grip: [0.33, 0.05] },
  'hud:portrait': 'art/hero/portrait.webp',
  // Green Valley
  'sky:Green Valley': 'art/green-valley/sky.webp',
  'prop:tree': 'art/green-valley/tree.webp',
  grunt: 'art/green-valley/grunt.webp',
  scout: 'art/green-valley/scout.webp',
  brute: 'art/green-valley/brute.webp',
  'boss:Big Gruff': 'art/green-valley/big-gruff.webp',
  'boss:Warlord Gor': 'art/green-valley/warlord-gor.webp',
  // Dust Canyon
  'sky:Dust Canyon': 'art/dust-canyon/sky.webp',
  'prop:cactus': 'art/dust-canyon/cactus.webp',
  'Bandit': 'art/dust-canyon/bandit.webp',
  'Coyote': 'art/dust-canyon/coyote.webp',
  'Cactoid': 'art/dust-canyon/cactoid.webp',
  'boss:Bandit Chief': 'art/dust-canyon/bandit-chief.webp',
  'boss:Sand Wyrm': 'art/dust-canyon/sand-wyrm.webp',
  // Frozen Pass
  'sky:Frozen Pass': 'art/frozen-pass/sky.webp',
  'prop:pine': 'art/frozen-pass/pine.webp',
  'Ice Imp': 'art/frozen-pass/imp.webp',
  'Yeti': 'art/frozen-pass/yeti.webp',
  'Snow Sniper': 'art/frozen-pass/sniper.webp',
  'boss:Alpha Yeti': 'art/frozen-pass/alpha-yeti.webp',
  'boss:Frost Colossus': 'art/frozen-pass/frost-colossus.webp',
  // Toxic Swamp
  'sky:Toxic Swamp': 'art/toxic-swamp/sky.webp',
  'prop:reed': 'art/toxic-swamp/reed.webp',
  'Bog Zombie': 'art/toxic-swamp/zombie.webp',
  'Spore Pod': 'art/toxic-swamp/pod.webp',
  'Sporeling': 'art/toxic-swamp/sporeling.webp',
  'Leech': 'art/toxic-swamp/leech.webp',
  'boss:Bog Hulk': 'art/toxic-swamp/bog-hulk.webp',
  'boss:Mother Spore': 'art/toxic-swamp/mother-spore.webp',
  // Volcano
  'sky:Volcano': 'art/volcano/sky.webp',
  'prop:rock': 'art/volcano/rock.webp',
  'Magma Imp': 'art/volcano/imp.webp',
  'Ember Hound': 'art/volcano/hound.webp',
  'Obsidian Golem': 'art/volcano/golem.webp',
  'boss:Cinder Golem': 'art/volcano/cinder-golem.webp',
  'boss:Inferno Titan': 'art/volcano/inferno-titan.webp',
  // Neon City
  'sky:Neon City': 'art/neon-city/sky.webp',
  'prop:lamp': 'art/neon-city/lamp.webp',
  'Street Thug': 'art/neon-city/thug.webp',
  'Drone': 'art/neon-city/drone.webp',
  'Riot Cop': 'art/neon-city/riot.webp',
  'boss:Riot Captain': 'art/neon-city/riot-captain.webp',
  'boss:Mech Enforcer': 'art/neon-city/mech-enforcer.webp',
  // Haunted Woods
  'sky:Haunted Woods': 'art/haunted-woods/sky.webp',
  'prop:grave': 'art/haunted-woods/grave.webp',
  'Ghoul': 'art/haunted-woods/ghoul.webp',
  'Wisp': 'art/haunted-woods/wisp.webp',
  'Banshee': 'art/haunted-woods/banshee.webp',
  'boss:Headless Rider': 'art/haunted-woods/headless-rider.webp',
  'boss:Hollow King': 'art/haunted-woods/hollow-king.webp',
  // Crystal Caverns
  'sky:Crystal Caverns': 'art/crystal-caverns/sky.webp',
  'prop:crystal': 'art/crystal-caverns/crystal.webp',
  'Crystal Crawler': 'art/crystal-caverns/crawler.webp',
  'Shard Bat': 'art/crystal-caverns/bat.webp',
  'Geode': 'art/crystal-caverns/geode.webp',
  'Shardling': 'art/crystal-caverns/shard.webp',
  'boss:Geode Brute': 'art/crystal-caverns/geode-brute.webp',
  'boss:Prism Queen': 'art/crystal-caverns/prism-queen.webp',
  // Storm Coast
  'sky:Storm Coast': 'art/storm-coast/sky.webp',
  'prop:palm': 'art/storm-coast/palm.webp',
  'Raider': 'art/storm-coast/raider.webp',
  'Storm Gull': 'art/storm-coast/gull.webp',
  'Harpooner': 'art/storm-coast/harpooner.webp',
  'boss:Raider Captain': 'art/storm-coast/raider-captain.webp',
  'boss:Kraken': 'art/storm-coast/kraken.webp',
  // Scrapyard Wastes
  'sky:Scrapyard Wastes': 'art/scrapyard-wastes/sky.webp',
  'prop:junk': 'art/scrapyard-wastes/junk.webp',
  'Scrap Bot': 'art/scrapyard-wastes/bot.webp',
  'Saw Drone': 'art/scrapyard-wastes/saw.webp',
  'Junk Tank': 'art/scrapyard-wastes/tank.webp',
  'boss:Crusher': 'art/scrapyard-wastes/crusher.webp',
  'boss:Junk Juggernaut': 'art/scrapyard-wastes/junk-juggernaut.webp',
  // Sky Fortress
  'sky:Sky Fortress': 'art/sky-fortress/sky.webp',
  'prop:pylon': 'art/sky-fortress/pylon.webp',
  'Sky Trooper': 'art/sky-fortress/trooper.webp',
  'Jetpacker': 'art/sky-fortress/jet.webp',
  'Shield Knight': 'art/sky-fortress/knight.webp',
  'boss:Sky Marshal': 'art/sky-fortress/sky-marshal.webp',
  'boss:Admiral Vex': 'art/sky-fortress/admiral-vex.webp',
  // The Void
  'sky:The Void': 'art/the-void/sky.webp',
  'prop:spire': 'art/the-void/spire.webp',
  'Void Spawn': 'art/the-void/spawn.webp',
  'Shade': 'art/the-void/shade.webp',
  'Horror': 'art/the-void/horror.webp',
  'boss:Herald': 'art/the-void/herald.webp',
  'boss:The Devourer': 'art/the-void/the-devourer.webp',
  // barrels (every region)
  'barrel:weapon': 'art/barrels/weapon.webp',
  'barrel:coins': 'art/barrels/coins.webp',
  'barrel:explode': 'art/barrels/explode.webp',
  'barrel:heal': 'art/barrels/heal.webp',
  'barrel:shield': 'art/barrels/shield.webp'
};
// Optional sound files: sound name (see SFX in js/audio.js, e.g. 'kill', 'coin', 'bossDown') → URL.
// A listed file replaces the synthesized sound; anything not listed stays synthesized.
const SOUNDS = {};
const FONT_FILES = ['fonts/PermanentMarker-Regular.ttf', 'fonts/BlackOpsOne-Regular.ttf'];
const ART_FILES = Object.values(SPRITES).map(v => typeof v === 'string' ? v : v.src).concat(FONT_FILES, Object.values(SOUNDS));
