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
  'sky:Green Valley': 'art/green-valley/sky.webp',
  'prop:tree': 'art/green-valley/tree.webp',
  grunt: 'art/green-valley/grunt.webp',
  scout: 'art/green-valley/scout.webp',
  brute: 'art/green-valley/brute.webp',
  'boss:Big Gruff': 'art/green-valley/big-gruff.webp',
  'boss:Warlord Gor': 'art/green-valley/warlord-gor.webp',
  'barrel:weapon': 'art/barrels/weapon.webp',
  'barrel:coins': 'art/barrels/coins.webp',
  'barrel:explode': 'art/barrels/explode.webp',
  'barrel:heal': 'art/barrels/heal.webp',
  'barrel:shield': 'art/barrels/shield.webp'
};
const FONT_FILES = ['fonts/PermanentMarker-Regular.ttf', 'fonts/BlackOpsOne-Regular.ttf'];
const ART_FILES = Object.values(SPRITES).map(v => typeof v === 'string' ? v : v.src).concat(FONT_FILES);
