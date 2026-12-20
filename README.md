# Gun Runner — prototype

A mobile-ad-style gun runner: one gunner, one very long road, 12 regions that loop harder.
Pure HTML5 canvas + vanilla JavaScript, no build step, works offline as an installable web app.

**Agents:** read [AGENTS.md](AGENTS.md) first. It covers the design intent, every system, the
balance numbers and how they were calibrated.

## Run it

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 8765
```
or `python -m http.server 8765`, or `npx serve -l 8765`. Then open http://localhost:8765/.

## Play

- **Steer:** drag (mouse or touch) or A/D. Firing is automatic.
- **Gates:** shoot them to raise their value, then run through the better side.
- **Barrels:** break them for guns, coins, heals and shields. The same gun twice = dual wield.
- **Coins:** enemies drop them and they fly to you. Spend them on permanent upgrades between runs.
- **Hordes:** each region has a horde stat check. Wipe out the whole swarm to keep going.
- **Bosses:** there's a mini-boss halfway and a boss at the end, then straight on into the next region.

## Tune

- **Tuning panel** (Tab, or the button top-right): every value is a slider. Export or import it as JSON.
- **Balance sim:** a bot plays the whole campaign at high speed and reports hours per region and the horde clear rate.
- **Dev keys:** J horde, M mini-boss, B boss, R restart region, 1–8 guns, G god mode, H hitboxes.

## Phone / offline

Host the folder on any HTTPS static host (GitHub Pages, Netlify Drop, …). Open it on the phone
once while online and use **Add to Home Screen**. After that it plays with no connection.

## Files

`index.html` · `js/config.js` (tunables) · `js/regions.js` (region content) · `js/engine.js`
(simulation) · `js/art.js` (sprite manifest) · `js/audio.js` (sound + music) · `js/render.js` (drawing) · `js/bot.js` (bot + sim) ·
`js/ui.js` (menus, saves, input, loop) · `sw.js` (offline cache) · `art/` (skin assets) ·
`tools/balance-console.js` (calibration helpers) · `tools/cutout.py`, `tools/texture.py` (art processing).

## Art

Cinematic painterly style matched to the owner's in-game sample: each region has a painted sky,
textured road and verge, roadside buildings, props, enemies and bosses, with haze, embers and a
colour grade on top. The hero is the owner's art (`art/hero/`), the 8 gun tiers are in `art/guns/`
and the pickups in `art/pickups/`. The HUD and menus use dark glass panels with neon edges.
Every image is listed in `js/art.js` (and cached for offline play). The sprite keys and art specs
are in AGENTS.md §8.

## Sound

All sound effects and a music track per region are synthesized in the browser, so there are no
audio files and it works offline. Music builds up for hordes and bosses. **Sound** (main and
pause menus) has music and effects volume, plus vibration on Android. Sound starts after the
first tap. To use a real recording for any sound, list it in `SOUNDS` in `js/art.js`.
Details: AGENTS.md §4 "Sound".
