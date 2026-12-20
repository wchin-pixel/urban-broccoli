# Gun Runner prototype — agent handoff

Context for any coding agent picking this project up (Cursor, Claude Code, etc.).
Read this whole file before changing anything. `README.md` is the short human version.

---

## 1. What this is and what the owner wants

A playable **gun-runner** prototype in the style of mobile ad minigames: a lone gunner auto-runs
down a road, steers left/right, auto-fires, shoots gates to change stats, breaks barrels, dodges
hazards and fights hordes, mini-bosses and bosses.

Plain HTML5 canvas + vanilla JS. **No build step, no dependencies.** The owner playtests and
tunes it on PC, plays it on a phone (including offline), and will later **re-skin it** using
their own art references (there is a sprite hook, see §8). Keep characters, names and art
original; reskinning is the owner's call.

### Requirements, in the order the owner gave them (all implemented)

**v1 — prototype**
- Gun runner: run, steer, shoot barrels, gates, enemy hordes and bosses. Tunable on PC.

**v2**
- **Solo character**: no allies, the player never multiplies.
- **Much harder**: more enemies, new enemy types, new bosses, road hazards.
- **12 regions** on one road, each with **its own enemies, hazards, mini-boss and boss**.
- The game doesn't end after a boss: you move **seamlessly into the next region**, "as if on a
  VERY long road". After region 12 the regions loop, harder (Loop 2, 3, …).
- Target **10–20 hours** of total play.
- **Playable on a phone with no internet** (PWA with a service worker).

**v3**
- **Coins drop physically** from enemies and **magnetise to the player**, so collecting feels good.
- **Coin amounts are always whole numbers.** The sources and sinks were rescaled to make this true.
- **In-run upgrades are NOT reset between regions.** Instead enemy difficulty scales so the
  balance stays in a similar place.
- **Enemies can't pass through wooden fences** (any `wall` hazard).
- **Same-gun pickup = dual wield.** A barrel holding the gun you already have adds a gun:
  DUAL → TRIPLE → QUAD.
- **Horde stat check**: the road stops, a screen-wide swarm of small minions must be wiped out to
  continue. Spaced through each region so that **on average ~70% of attempts succeed**, taking
  into account the upgrades the player has.

The owner liked the v3 direction. Preserve these rules when extending.

---

## 2. Running it

Serve the folder over HTTP. The service worker and some previews won't work from `file://`.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 8765   # Windows, no installs
```
```bash
python -m http.server 8765        # or: npx serve -l 8765
```
Then open http://localhost:8765/.

- **Phone / offline:** GitHub Pages serves `main` at https://wchin-pixel.github.io/urban-broccoli/, so
  pushing to `main` is a release. Phones use "Add to Home Screen" (iOS Safari) or "Install app" (Android Chrome),
  then open the icon once online. iOS Home Screen apps have storage separate from Safari, which is why.
  A badge (`#offline` in `index.html`) shows "Ready to play offline" once the service worker has cached
  everything. The service worker is network-first, so an online phone always picks up new builds. Every file in
  `ART_FILES` must exist, or the precache (and so offline play) fails.
- **Tuning panel:** on the right; Tab toggles it. It is hidden by default on screens < 900 px wide.

---

## 3. Files and architecture

| File | Role |
|---|---|
| `index.html` | Layout (canvas `#c`, `#ui` menu overlay, `aside#panel` tuning panel), PWA tags, script tags, SW registration (https/localhost only). |
| `js/config.js` | `DEFAULTS` (every tunable), `SCHEMA` (slider groups for the panel), `WEAPONS` (8 tiers), `GATES`, `UPGRADES` (permanent shop). |
| `js/regions.js` | `REGIONS[12]`: palette, sky, props, enemy roster, hazards, ambient, mini-boss, boss, `hpMul`, `hordeMul`. Data only. |
| `js/engine.js` | Simulation only, no drawing or DOM: run/region lifecycle, spawners, combat, coins, horde, bosses, enemies, hazards, `update(dt)`. |
| `js/art.js` | `SPRITES` image manifest, optional `SOUNDS` file overrides, and `ART_FILES` (everything to cache). Data only; also imported by `sw.js` (§8). |
| `js/audio.js` | Synthesized sound effects, per-region music sequencer, Sound settings, haptics (§4 Sound). No files needed. |
| `js/render.js` | Canvas drawing (pseudo-3D projection), textured ground, facades, region atmosphere, sprite loading, fallback shape art, HUD. |
| `art/` | WebP art: `hero/`, `guns/` (8 tiers), `pickups/`, and one folder per region (sky, road, verge, facades, props, enemies, bosses). |
| `tools/cutout.py`, `tools/texture.py` | Background removal into trimmed WebP sprites, and seamless ground tiles (§8). |
| `js/bot.js` | Autoplay bot (`botSteer`), shop AI (`botShop`) and the headless **balance sim** (`simStart`/`simChunk`/`simEnd`). |
| `js/ui.js` | Save and config persistence, menus, shop, input, tuning-panel binding, sim UI, main loop, `window.__gr` debug hook, boot. |
| `sw.js` | Offline cache, network-first. **Bump `VERSION` on every release.** |
| `manifest.webmanifest`, `icons/` | PWA install metadata. |
| `serve.ps1` | Tiny localhost static server (PowerShell HttpListener). |
| `tools/balance-console.js` | Paste-into-DevTools helpers for the sim and horde calibration (§7). |

**Script model:** classic `<script>` tags (not modules) sharing global scope, loaded in this
order: config → regions → engine → art → audio → render → bot → ui. Three globals hold all state:
- `C`: live config (DEFAULTS merged with saved tuning).
- `S`: persistent save.
- `G`: the current run.

**World:**
- `x` runs across the road, from `-ROAD` to `ROAD` (ROAD = 3).
- `z` is distance along one endless road. The camera is `CAM_BACK` behind the player and draws `VIEW` = 85 units ahead.
- The logical canvas is 540 wide. `H` is dynamic (900–1170) so it fits phones.

**Region layout:**
- `buildRegion` fills `G.sched` with `[z, spawnFn]` entries sorted by z. Each spawns lazily once `z < G.z + VIEW`.
- Segment types: gate, barrels, horde, hazard, mixed, elite.
- The horde stat check sits in the window 18–40% (and 60–88% if there are 2+ per region), kept clear of the mini-boss (50%) and the boss (100%).

**Phases** (`G.phase`):
- `run`: moving.
- `swarm`: horde stat check; the player stops.
- `mini` and `boss`: stop and fight.
- After a boss dies: `enterRegion(n+1, G.z + 12)`. The palette blends over about 70 units, so there is no loading screen.

---

## 4. Systems: how they work now

### Scaling
```
hpScale(n, p) = enemyHpBase · hpGrowth^n · region.hpMul · (1 + intraRamp·p) · G.adapt
dmgScale(n)   = 1 + floor(n / enemyDmgStep)
coinScale(n)  = coinMult · coinGrowth^n · metaCoin
weaponCap(n)  = min(7, n + 1)      // highest gun tier that can appear in region n
```
`n` counts regions across loops (n = loop·12 + r). `p` is progress through the region (0–1).

### Carry-over and enemy scaling (v3)
- Every in-run pickup persists across regions (`carryOver: 1`): gate bonuses, gun tier, dual level, shields.
- At each `enterRegion`: `G.adapt = max(1, runPower()/runFree) ^ runAdapt`.
  - `runPower()` (via `dpsProxy`) is your firepower from pickups divided by firepower with no pickups, using the same gun. It respects the fire-rate, stream and pierce caps.
  - `runFree = 2`: you keep a 2× head start from what you carried.
  - `runAdapt = 0.65`: the remainder is partly matched.
- The region banner shows `ENEMIES ×N` when adapt > 1.05.
- Lesson learned: `runAdapt: 1` with no head start made pickups pointless once their caps were hit. The bot stalled at region 10 after 25 simulated hours. Don't go back to full matching without re-running the sim.

### Coins (v3): always whole numbers
- `coinValue(base)` gives a whole number ≥ 1 (stochastic rounding, so the average is exact).
- `dropCoins(x, z, value, maxPieces, fly)` splits the value into whole-number pieces in `G.drops`.
- `updDrops`:
  - Coins pop out with physics.
  - Within `coinMagnet` (9) of the player, or once the player has passed them, they home in with acceleration. `fly = true` (boss and horde rewards) homes in regardless of distance.
  - `addCoins` only ever adds whole numbers.
- Values: kill = `coinValue(enemy.co)`, barrel = 15, turret/roller = 2, mini = `miniCoins`, boss = `bossCoins`, horde clear = `swarmCoins`.
- Upgrade costs were multiplied by 28.6 when coins became whole numbers (a basic region-1 kill = 1 coin).
- Uncollected coins are lost on death.
- **Never introduce fractional coin amounts.**

### Gun barrels and dual wield (v3)
- A gun barrel stores `gun`. That is the next tier with probability `weaponUpChance` (if under `weaponCap`); otherwise it is your current gun.
- Same gun → `G.dual++`, up to `maxDual` (3). Each level multiplies damage by (1 + `dualDmg` = 0.35) and fire rate by (1 + `dualRate` = 0.2).
- Dual level **persists** when you move up a gun tier.
- Lower tier, or already at max dual → coins instead.
- Barrel labels show `DUAL/TRIPLE/QUAD <gun>` in gold. Extra guns are drawn on the player and volleys alternate between them.

### Horde stat check (v3)
- `spawnSwarm` runs 36 units before the stop.
  - Minion count = `swarmCount · (1 + swarmCountGrowth·k)`, where k = region index + 4·loop.
  - Minion HP = `swarmHp · (1 + swarmHpGrowth·k) · region.hordeMul`, times hpScale.
  - Minions are laid out on a 12-wide staggered grid with a fixed radius of 0.2.
- Minions wait, then march straight at the player (no homing, no separation).
- Each minion that reaches the player line costs `swarmBreachDmg · dmgScale` HP. This bypasses i-frames; dodge and shields still apply.
- Clear = none left → `swarmCleared()`: coin burst, back to `run`.
- `SwarmLog.tries/wins[n]` feeds the sim.

### Fences (v3)
- `fenceBlock(e, walls, dt)` runs after enemy movement **and** after `separate()`.
- An enemy crossing a wall's z outside its gap is held just beyond the wall and slides toward the gap.
- Applies to every `wall` hazard in every region.

### Other systems
- **Gates:** additive % for damage and fire rate (total capped at `gateBonusCap`), plus range, multishot (≤ `maxMultiBonus`), pierce (≤ `maxPierceBonus`) and heal. Shooting a gate raises its value; bad gates are negative.
- **Enemy behaviours** (`b`): walk, run, zig, shoot, leap, boom, heal. Shapes (`s`): human, blob, beast, mech, orb, crawler, worm. Optional fields: armour (`ar`), splitting (`sk`/`sn`), flying (`fly`).
- **Hazards** (`k`): spikes, wall (with gap), pool (dot/slow/slip), roller, mine, laser, turret, geyser. Regions theme them through data.
- **Ambient:** rain (telegraphed impacts), wind gusts, fog.
- **Bosses:** attack list `[type, cooldown, params]` using fan, burst, summon, slam, bombs, laser, rain, shield, charge. `p2` holds the enraged phase. A boss is invulnerable until its phase starts.
- **Meta shop:**
  - Damage, fire rate, HP, crit, range, coin gain and dodge.
  - Armory sets your starting gun, capped by region.
  - Start shields.
  - Cost = `base · costGrowth^level`.
- **Checkpoints:** `S.snaps[n] = {weapon, bonus, shields, dual}` is saved on entering region n. Starting region n restores it.

### Persistence
- `localStorage['gunrunner.save.v2']` holds the save object (`v: 3`). `migrate()` converts v2 coins ×28.6.
- `localStorage['gunrunner.config.v3']` holds the tuning. This key was bumped when the economy changed, because old tuning would break it. **Bump it again** if you change `DEFAULTS` in a way stored configs would break.
- The Stats menu exports and imports a base64 save code.
- `localStorage['gunrunner.audio.v1']` holds the Sound menu settings (`AudioCfg`: music, sfx, haptics).

### Sound (`js/audio.js`)
Every sound and all music are **synthesized live with Web Audio**: no audio files, nothing to
download, nothing to license, and it works offline.
- **Engine hooks:** `engine.js` calls the global `sfx(name, arg)` at game events (shot, hit, kill,
 coin, gate, barrel rewards, hurt/dodge/shield, explosions, boss attacks, horde in/clear, …).
 `sfx` does nothing before the audio context exists or while `Sim.on`, so the sim, the bot and
 headless tests stay silent and unaffected. It also swallows errors, so sound can never break `update()`.
 New events: add a function to the `SFX` table and call `sfx('name')` from the engine.
- **Throttling:** `SFX_MIN` sets a minimum gap per sound so fast guns and hordes don't stack
 into noise. `arg.x` pans the sound to one of 5 fixed stereo positions.
- **Music:** a step sequencer. `SONGS[12]` (one per region: root, scale, bpm, chord progression,
 drum kit, lead waveform, plus a seeded 2-bar melody) and `MENU_SONG`. `audioTick()`, called
 every frame by `ui.js`, picks the intensity: 0 menu pads, 1 running, 2 horde or mini-boss
 (busier hats and melody), 3 boss (faster, driven bass). Changes land on beat or bar
 boundaries. Music ducks under the pause menu; boss stingers play on entering a boss phase.
- **Mobile:** the context is created on the first tap or key (browsers require a gesture).
 iOS: `navigator.audioSession.type = 'playback'` lets it play with the silent switch on (iOS 17+);
 older iOS respects the switch. Audio suspends when the app is hidden. Android: haptics via
 `navigator.vibrate` (the `HAPTIC` map); iOS Safari has no vibration API.
- **Real sound files:** `SOUNDS` in `js/art.js` maps a sound name → file URL. A listed file
 replaces the synthesized version and is cached offline with the art.
- **Gotcha:** every envelope gain starts at 0. A gain node defaults to 1, and at some start
 times the source runs one sample before its envelope begins, which gave random loud clicks.

---

## 5. Current balance (measured with the bot sim, not a human)

| Metric | Result |
|---|---|
| Bot time to clear all 12 regions | **≈ 7–9 simulated hours** (two runs: 7.1 h and 8.7 h). Humans are expected to take longer (aim: 10–20 h). |
| Horde clear rate over all attempts | **67% and 68%** in two full campaigns (target 70%). |
| Fresh character, no upgrades | The bot dies at region 1's horde: the first few runs exist to buy upgrades. |

Per-region `hordeMul` (in regions.js) came from two calibration rounds, geometric-mean averaged,
then hand-adjusted (Neon City down, The Void up):
`0.6, 1.7, 1.8, 1.0, 6.4, 1.6, 0.6, 0.75, 1.0, 0.9, 2.0, 1.4`.
**Volcano's 6.4 is an outlier.** It reflects how strong the bot usually is when it arrives there
(region 4 is a grind). It deserves a human check.

Sim results are noisy (±10% horde rate, ±2 h between runs). Run at least 2 sims before judging a change.

---

## 6. How to change things safely

- **New tunable:** add it to `DEFAULTS` **and** to a `SCHEMA` group, as `[key, label, min, max, step, restartFlag]` (step `'b'` = checkbox; restartFlag 1 = applies from the next region). The panel builds itself from SCHEMA.
- **New enemy, hazard or boss:** add data in `regions.js`. Only add engine code for a genuinely new behaviour or hazard kind. Each region's roster must stay unique.
- **New world object:** add it to `G` in `newRun`, update it in `update()`, draw it in `render()` via `add(z, fn, bias)`. Use the `bias` argument for ground decals instead of shifting z: shifting z hid pools and spikes once.
- **Coins:** only through `coinValue` + `dropCoins` (or `addCoins` with whole numbers).
- **Every release:** bump `VERSION` in `sw.js`. Otherwise installed phones keep the old cache until they next go online.
- **Testing in an automated or hidden browser tab:** `requestAnimationFrame` is throttled when the tab is hidden. Step the game directly: `__gr.newRun(n); for (...) { botSteer(); __gr.update(1/30) }`, then `__gr.render()` and screenshot.
- **Polluted save while testing:** run `localStorage.clear()` and reload. God-mode loops write checkpoints into the real save unless you run inside the sim (`Sim.on` blocks `saveGame`).

---

## 7. Balance sim and calibration workflow

**In the UI:** the panel's "Balance sim" section. The bot plays from a fresh save at high speed,
buying upgrades between runs. It reports time per region, deaths, upgrades bought and the
**horde clear rate**. Your real save is untouched.

**From the console:** paste `tools/balance-console.js` into DevTools on the running game, then:
```js
__start({ swarmHp: 1.4 });   // optional config overrides, restored afterwards
__step();                    // repeat until it prints the summary (each call ≈ 18 s of work)
__calStart(); __work();      // per-region horde calibration (repeat __work until it prints DONE)
```

**Horde calibration method that worked:**
1. Run a full sim. This records each region's **arrival state** (`d.arrive[n]`: upgrades plus checkpoint).
2. For each region, bisect `hordeMul` so the bot clears about 70% of 20 attempts from that arrival state. Each attempt plays the region from its start, so pickups before the horde count.
3. Repeat with a second sim and take the geometric mean of the multipliers (arrival states vary a lot between sims).
4. Arrival-state rates come out lower than the full-campaign rate, because retries happen with more upgrades. So finish by scaling the global `swarmHp` until the **full-campaign** horde rate is about 70%. Rough results: 1.05 → 88%, 1.4 → 79%, 1.55 → 67–68%, 1.7 → 60%.

**Pacing levers:**
- Economy: `coinMult`, `coinGrowth`, `costGrowth`.
- Enemies: `hpGrowth`, `enemyHpBase`.
- Run scaling: `runAdapt`, `runFree`.
- Example measurement: `costGrowth` 1.24 instead of 1.22 pushed the bot from about 7 h to about 12 h (measured before v3).

---

## 8. Skinning hook

### Art direction (owner's choice, Dec 2026)
Cinematic painterly mobile key art, matched to the owner's in-game sample (dark moody frames, warm haze, neon
accents, wet asphalt, roadside ruins, embers). No comic ink outlines. HUD and menus are dark glass panels with
neon edges (cyan `#2ad8ff`, magenta `#ff2bb0`, gold coins) in a bold italic system font.
- **Hero:** the owner supplied and approved their own character art. `art/hero/run.webp` is the runner cut from
  their in-game sample (background removed with `cutout.py --ai`), `portrait.webp` the HUD face. Use only the
  owner's art for the hero: **don't draw or generate hero art yourself**. Keep every other character, name and
  asset original.
- The hero is one running pose, so it gets procedural motion: a footfall bounce and squash (`run` in `sprite()`),
  dust puffs, a slight lean into steering and no sideways sway. Shots and the muzzle flash leave the launcher
  (`muzzle` on the `player` entry). The current gun tier is carried on her (`mounts`: across her back, then hips;
  `holsters` for pistol and SMG), one more per dual level. A run-cycle strip from the owner would replace the
  bounce automatically; hero frames without the launcher would let her hold each tier's gun instead.
  On-screen size is the visual-only `heroH` slider (Feel & debug): the art's height in world units, default 1.8,
  so she stands about as tall as a regular enemy (1.4) once her raised launcher is counted. The hitbox stays `PLAYER_R`.
  The key was renamed from `heroSize` so old saved tuning (3.4, far too big) no longer applies.
- **Regions:** each region has a sky, a road texture, a verge tile, three facades, props, every enemy, its
  mini-boss and boss in `art/<region-slug>/`, plus a `look` entry in `regions.js` (below).
- Pickups (`art/pickups/`) and the 8 gun tiers (`art/guns/`) are shared by every region.

### Renderer pieces that use art
- **Ground:** `road:<Region>` spans the road plus a small shoulder (`±(ROAD + 0.45)`) and tiles vertically;
  `verge:<Region>` tiles out to both sides. `groundTex()` bakes them into one mipmapped strip per region and
  `drawGround()` samples it per screen row; rows switch region exactly at the region border. A region without
  both textures falls back to the flat shaded road.
- **Facades:** `facade:<Region>:1..N` are building fronts painted face-on. `addFacades()` stands them as angled
  walls beside the road (far end on the verge line, near end further out) and slices them so they depth-sort.
- **`look`** (per region, optional): `props` (prop types along the road, repeat to weight), `haze`/`hazeA`
  (horizon haze), `glow` (light down the road), `embers` (particle colour), `dust` (footfall dust), `shade`
  (vignette), `grade` (multiply tint), `facadeX`/`facadeH`/`facadeAng` (facade distance, height, angle).
  Regions without `look` keep the old prop placement and no atmosphere. Gameplay fog (`amb.fog`) is drawn in the
  `haze` colour from the horizon down, so the painted sky stays visible.

### Sprite keys
`SPRITES` in `js/art.js` maps key → image. It is data only: `sw.js` imports it, so every file it
lists is cached for offline play automatically (a missing file makes the offline install fail). Keys:
- `'player'` (with `anchor`, `muzzle`, `mounts`, `holsters`, see the comment in `art.js`), `'player:idle'` (optional)
- an enemy's display name or its key (`'Ice Imp'` or `'grunt'`). The name is tried first, because two regions share the key `imp`.
- `'boss:<Boss name>'` for mini-bosses and bosses
- `'barrel:<reward>'` (weapon / coins / explode / heal / shield), falling back to `'barrel'`
- `'gun:<Weapon name>'`: side view, muzzle right, with `len` (real length, person = 1.3) and `grip`. Used on the
  hero, the HUD gun panel and above weapon crates
- `'coin'`, `'wall'` / `'wall:<Region>'` (barrier block repeated across `wall` hazards), `'hud:portrait'`
- `'prop:<prop type>'`: roadside props (height from `PROP_H` in `render.js`, default 2)
- `'sky:<Region name>'`, `'road:<Region name>'`, `'verge:<Region name>'`, `'facade:<Region name>:N'`

A value is a URL, or `{ src, frames, fps }` for a horizontal strip of equal-width frames (the
hero's frames advance with distance run). Images are drawn bottom-centred at the entity's
height. Single-frame sprites get a small bob, a ground shadow and a white hit flash. Any key
without an image falls back to the shape art.

### Producing art
Generate on a flat magenta `#FF00FF` background (pure green `#00FF00` for pink or purple subjects), then:
```
python tools/cutout.py in.png art/<region>/<name>.webp --height 520 --ai      # characters, props, facades, pickups
python tools/cutout.py sky.png art/<region>/sky.webp --backdrop --crop-bottom 0.9 --width 1400
python tools/texture.py road.png art/<region>/road.webp --size 480x854 --axes y
python tools/texture.py verge.png art/<region>/verge.webp --size 512x512 --axes xy
```
- `--ai` cuts out with a segmentation model (rembg birefnet) intersected with a colour key; it handles glows,
  smoke and background-coloured pockets. Install with `python -m pip install "rembg[cpu]" numpy` (on Windows
  also the MSVC runtime). Without `--ai` the cutout is a flood fill from the border, which suits foliage-heavy
  facades that `--ai` sometimes eats.
- Sizes used: regular enemy 520 px tall, big 560, mini-boss 680, boss 720, tall prop 640, low prop 360,
  facades 1100 wide, pickups 300 tall, guns 560 wide.
- Characters come out painterly when generated from a text description plus style references (the owner's
  sample and a finished enemy). Using an old outlined sprite as the reference brings the outlines back.
- Textures must be strictly top-down with no perspective; `texture.py` crossfades the edges so they tile.

### Hero art spec (for the owner)
- Seen **from behind** (the camera follows the runner), on a transparent PNG/WebP, feet on the bottom edge.
- Optional run cycle: one horizontal strip of equal-width frames (6–8 is plenty), e.g.
  `player: { src: 'art/hero/run.webp', frames: 8, fps: 12, anchor: 0.6 }`.
- Optional frames without the launcher, so the current tier's gun can be drawn in her hands.

---

## 9. Debug controls

| Key | Action |
|---|---|
| Drag / A D / ← → | Steer |
| P / Esc | Pause |
| Space | Start / retry |
| R | Restart region |
| J | Skip to horde |
| M | Skip to mini-boss |
| B | Skip to boss |
| 1–8 | Set gun |
| G | God mode |
| H | Hitboxes |
| Tab | Tuning panel |

- **Panel:** jump to any region, + Coins, Unlock next region, export/import config JSON, reset defaults.
- **Console:** `__gr` exposes `G`, `S`, `C`, `update`, `render`, `newRun`, `simStart`, `simChunk`, `sim`.
- **Debug overlay** (panel → Feel & debug): FPS, DPS, entity counts, coins in flight, enemy ×adapt.

---

## 10. Known gaps and good next steps

- **No human playtest yet** of the v3 balance. The 7–9 h and 68% figures are the bot's. A human session (Stats menu shows play time) would validate both.
- Gate damage and fire-rate bonuses are **additive**, so each new gate matters less late in a long run. Consider multiplicative gates if long runs feel flat.
- Volcano `hordeMul` 6.4 (see §5).
- Possible additions: a coin-magnet upgrade, a pause-menu summary of carried power.
- Sound is synthesized and has only been level-checked by rendering offline; it needs an ears-on pass on real phones. Any sound can be swapped for a file via `SOUNDS`.
- The cinematic renderer (textured ground, facades, haze, vignette, grade) has only been timed in a software-rendered
  headless browser. Check frame rate on a real phone; the cheapest levers are fewer facade slices, dropping the
  `grade` multiply, or a lower `dpr` cap.
- The hero is one pose; a run-cycle strip and launcher-free frames from the owner would add leg animation and let
  her hold each gun tier (§8 hero art spec).
- Art weak spots worth a repaint if they bother the owner: The Void's verge is near-black with little texture and
  its road lines are pale; the Scrapyard verge repeats at half its tile size; the Kraken is very wide at boss height.
