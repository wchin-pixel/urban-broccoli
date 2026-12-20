// ============================================================
//  ART — image manifest for the skin. Data only: sw.js imports this file too, so every
//  image listed here is cached for offline play. Any key without an image falls back to shape art.
//
//  Keys:
//    'player'                 the hero, seen from behind      'player:idle'  optional, while stopped
//    enemy name or key        'Ice Imp' or 'grunt' (the name wins, so two enemies sharing a key can differ)
//    'boss:<Boss name>'       mini-bosses and bosses
//    'barrel:<reward>'        weapon / coins / explode / heal / shield, falling back to 'barrel'
//    'gun:<Weapon name>'      extra guns drawn on the hero when dual-wielding
//    'prop:<prop type>'       roadside props (tree, cactus, pine, ...)
//    'sky:<Region name>'      painted backdrop; its bottom edge sits on the horizon
//  Value: a URL, or { src, frames, fps } for a horizontal strip of equal-width animation frames.
//  Sprites are drawn bottom-centred at the entity's height, so trim them to the feet (tools/cutout.py).
// ============================================================
const SPRITES = {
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
