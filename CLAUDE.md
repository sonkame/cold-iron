# Cold Iron: notes for whoever works on this next

Read this first. It carries everything learned while building the site, so work can go on in a new chat with no other history. Last updated 31 December 2026.

Cold Iron is an unofficial, one-page Elden Ring tribute: https://github.com/sonkame/cold-iron, branch `main`. The aim is a page that feels like a living thing: everything can be scrolled, hovered, touched, pulled, struck or thrown, with real physics behind it. The first inspirations were https://www.3dyco.com/personal/the-imperative-to-fall and https://www.scrolltide.co/.

## How the owner wants it handled

- **Every change goes into this repository**, committed and pushed to `main`. This is the real copy.
- **The preview beside the chat must match it.** It is a private Claude artifact called "Cold Iron, an Elden Ring tribute", and the owner looks at the site there. After pushing, update the changed files in it too (since 31 December 2026; before that it had been left behind, and fixes seemed not to work).
- **`cold-iron.html` must always be current.** It is the whole site in one file, there so the owner can download, open and edit it.
- Big titles must be easy to read, sharp-edged, and still throwable. Their coloured outline should be barely noticeable.
- Titles should look lit by the place they stand in, never flat.
- The opening screen stays calm. The bright light belongs to the scroll past it.
- The wind is a breeze: clearly there, with gusts, "not too calm", but never hissy or harsh. Moving the mouse and scrolling should be heard as a soft swish of air, but never as a loud jump. (Every complaint about hiss and wooshing up to 31 December was about the first version, because the preview had not been updated. Once the owner heard the page with no wind at all, they asked for a breeze back.)
- Explain things in plain words, with steps, and say which file to open.

## Making a change

1. `git pull`. The owner may have edited files on GitHub. (If the clone is shallow, `git fetch --unshallow` before merging.)
2. Check whether `cold-iron.html` was edited by hand: run `python3 tools/build_single.py`, then `git diff --stat cold-iron.html`. No difference means it matches the source files. If there is one, `git checkout cold-iron.html` and copy the hand edits into the source files first, because building overwrites them.
3. Edit the source files (`index.html`, `css/`, `js/`), not `cold-iron.html`.
4. `python3 tools/build_single.py`
5. `node tools/check.mjs`, look at the pictures, then `node tools/check.mjs --single`. Add `--phone` when layout or titles changed.
6. Commit the sources and `cold-iron.html` together, and push.
7. Update the same source files in the preview artifact. It uses `index.html`, `css/`, `js/`, `lib/` and `fonts/`, not `cold-iron.html`.

To look at it by hand: `python3 -m http.server 8000`, then http://localhost:8000. Double-clicking `index.html` shows an unstyled page, because browsers block modules from file://. Double-clicking `cold-iron.html` works.

## The page, top to bottom

| Section | Title | What happens |
|---|---|---|
| `#field` | ELDEN RING | Misty grass field and a huge ring of iron shards. Strike the ring, or scroll through it |
| `#broken` | BROKEN | The ring has burst; shards drift. Press and hold gathers them, letting go scatters them |
| `#wander` | WANDER | Six regions, each with its own weather and a cloth banner that can be pulled and torn off |
| `#become` | BECOME | A harp of eight strings, one per attribute. Ten classes tune it. Level = sum of the eight minus 79 |
| `#die` | DIE | A turning drum of 9,000 grains, one per million deaths, that can be stirred, spun and lit by cause |
| `#mend` | MEND | Three choices (mend, stars, burn) covering the six endings |
| `#again` | AGAIN | Timeline 2022 to 2028, a tally of what the visitor did, and "Begin journey 2" |

Restarting keeps the chosen ending: the next journey opens in the `mended`, `starlit` or `ashen` world (saved in localStorage as `cold-iron`). The body text is also loose: words and letters sit on springs and can be thrown.

## Files

No framework and no build step for the site itself. WebGL2 through three.js 0.187.0.

- `js/main.js` the director: builds the controls, `layout()` (camera stops and palette stops along the scroll), `form` (where the shards go in each section), `arrange()`, pointer handling, `frame()`, quality control, `boot()`
- `js/palettes.js` light, fog, grass and weather for every place. The first file to open for "change the colours or mood"
- `js/data.js` region text, class stats, death causes, timeline, endings. Other words are in `index.html`
- `js/letters.js` the blade alphabet and `layoutWord()`
- `js/iron.js` blades and shards: shape, metal and title shading, spring physics, heat, `spell()`, `ring()`
- `js/stage.js` camera, HDR target, bloom, light shafts, title outline (`TRACE`), final picture (`FINAL`)
- `js/shared.js` uniforms and shader code everything shares (sky, fog, heat colour, ground)
- `js/world.js` sky, ground, grass, water, mist, birds
- `js/wind.js` one screen-space fluid wind that everything reads from
- `js/weather.js` motes, leaves, snow, rain, embers, sparks
- `js/cloth.js` banners and their woven pictures
- `js/harp.js` strings; `js/drum.js` + `js/grains.js` the grains, solved in a Web Worker
- `js/type.js` loose words; `js/scroll.js` weighted scrolling; `js/audio.js` synthesised sound, off by default
- `lib/three.js` a cut-down three.js; `fonts/` Grenze and Grenze Gotisch
- `tools/` build and check scripts, not part of the site

## Where to turn the common knobs

**Titles**
- Words: `data-word` in `index.html` (`data-narrow` is the phone version, with `&#10;` for a line break).
- Only the letters **A B C D E G I K L M N O R W** exist. A missing letter crashes the layout, so draw it in `GLYPHS` first. A stroke is `[x0, y0, x1, y1, width]`, cap height 1, shoulder end first and point last.
- A title may use at most 56 blades (`NW` in `iron.js`). ELDEN RING uses 52; the rest use 15 to 39.
- The first letter of each word is full height, the others 0.8 (`SMALL`).
- Blade outline: `TITLE` in `iron.js`. Thickness: end of `spell()`; phones under 600 px get thicker blades.
- Lighting: the `if(vT>0.)` block in `iron.js`. Sun colour from above, the place's air colour (`wc` in the palette) from below, a glint every 7 seconds, silver on dark places and dark steel on bright skies.
- Coloured outline: last lines of `FINAL` in `stage.js`. `tr.r*.36` is the line, `.035` the soft glow, `hueTime*.045` the speed. An earlier, stronger version was too much.

**Opening screen brightness**
- In `frame()` in `main.js`, by the comment "the opening screen stays calm". `past` goes from 0 to 1 between 1.1 and 0.75 screens before BROKEN. `capRing` 0.4, `capBlade` 0.6 and `heatK` 0.25 are the calm values; 2, 2 and 1 are full.
- The opening mood itself is `field` in `palettes.js`.

**Sound**
- Volumes are seven numbers at the top of `js/audio.js`: `BREEZE` (wind), `MOVES` (air stirred by the mouse and by scrolling), `HUM` (low drone), `HITS` (struck metal), `STRINGS` (harp), `ENDINGS` (the chord when an ending is chosen) and `SAND` (the drum). `SAND` is 0, and at 0 its noise is never even created. Leave it off unless asked.
- The wind is in `makeBreeze()` and `update()`: `breeze` is its body, `voice` a soft band that drifts up and down in pitch with each gust, `grass` a light rustle on top. `blow` is the gust shape; its 0.3 is how much air is left between gusts.
- `swish` follows the mouse, left and right too, and `rush` is a deeper one for scrolling. Their strength is `hand` and `fall` in `frame()` in `main.js`: quick to rise (0.14 s), slow to fade (0.55 s), and levelling off (`x / (x + 2.2)`) so a wild flick stays gentle. Fast movement peaks at about -32 dBA, 8 to 11 dB over the breeze; the first version jumped 14 to 19 dB and was far too loud. The hum is not told about movement at all.
- Measured at the 60% slider: about -40 dBA on the field, gusts to -35, lulls to -45, the storm region 4 dB more.
- The hum's tones must stay in exact 2:3:4 steps with no detune. Slightly off tones beat against each other, which was heard as a constant "woosh woosh". The ending chords must not glide in pitch or open a filter, for the same reason.
- Anything made of noise hisses, including the echo of a click. The room echo is cut above 900 Hz and the tick of a metal hit is kept out of it.
- `pluck()` makes notes softer the faster they come. Without that, sweeping the mouse over the harp plays 20 notes a second and was 40 dB above the background.
- Scrolling through the ring plays one `strike` in `frame()` in `main.js` (0.25 going down, 0.15 going up).
- When checking sound, include the `strike()` and `pluck()` calls, not only `update()`. Leaving them out hid the real culprits twice.
- The visitor's own volume: the speaker beside "Sound is on" (`#volume` in `index.html`, the block under the comment "sound:" in `main.js`, the "volume" rules in `site.css`). It opens on hover, tap or Enter, starts at 60%, and is remembered in localStorage as `cold-iron-volume`. 60% is the level the six numbers were balanced at.
- Overall volume: the 0.85 in `gain()`.

**Speed**
- `tier()` in `main.js` picks grass, shards and resolution from the graphics card. `stageAdapt()` lowers sharpness when frames run late.
- Press the backtick key, or open with `#stats`, for a frame rate readout.

**Jump links:** `#field #broken #wander #become #die #mend #again`.

## Things that will bite

- `build_single.py` rewrites modules with simple patterns. It only understands `import * as T from '../lib/three.js';`, `import { a } from './x.js';` on one line, and `export const|let|function|class`. No default exports, no renamed imports.
- A new `js/` file must be added to `ORDER` in `build_single.py`, after everything it imports.
- `drum.js` starts its worker with one exact line that the build script replaces. If that line changes, change the script too. No code may contain a closing script tag.
- `groundH` exists twice, in `util.js` and as shader code in `shared.js`. They must match.
- three.js is cut down. If `T.Something` is undefined, add it to `tools/three-entry.js` and rebuild outside this folder. With these versions the result is byte for byte the current file:
  ```
  npm i three@0.187.0 esbuild@0.28.2
  npx esbuild three-entry.js --bundle --minify --format=esm --legal-comments=inline --outfile=three.js
  ```
- Instance order in `iron.js`: 0 to 55 title blades, then 8 spares (string weights, then drum paddles), then 18 banner posts and bars, then the shards from `NB` up.
- With `#test` in the address the page stands still until `coldIron.frame(1/60)` is called. That is how the check script gets steady pictures. The grains look neatly stacked in those pictures because their worker has had no real time to run; that is not a bug.
- `.open` is already the style of the big section openings. Do not use it as a state class; the volume blade uses `.out`.
- `window.coldIron` exposes everything for poking at in the console.
- People who ask for reduced motion get a calmer page. Keep that working.

## History

- 25 Dec 2026: built, tested and published as a private Claude artifact.
- 26 Dec: a single-file version, after opening `index.html` directly showed an unstyled page.
- 26 Dec: titles redrawn as a serif small-caps blade alphabet for readability, with a faint drifting outline.
- 26 Dec: titles lit by the sun and air of each place.
- 26 Dec: opening screen calmed; the blaze moved to the scroll past it.
- 26 Dec: moved to this repository, then `cold-iron.html` and its build script added.
- 26 Dec: these notes, `tools/check.mjs` and `tools/three-entry.js` added.
- 30 Dec: wind sound remade as a soft breeze that hardly reacts to the mouse or scrolling. Still too much, so later the same day it was turned far down and made to come in slow breaths; the hum and metal hits were lowered too. Then the sounds set off by moving were calmed: harp strums, the hiss of the drum, the clang on passing the ring, and a hum that sped up. Last, the wind and sand were switched off altogether to get rid of the hiss.
- 31 Dec: the wooshing removed. The hum no longer pulses and is much quieter, and the endings play a soft chord in place of a loud rising sweep.
- 31 Dec: a speaker with a volume slider added beside "Sound is on". The preview artifact brought up to date.
- 31 Dec: the wind brought back as a gusty breeze, after hearing the page with none. Then a soft swish for the mouse and a rush for scrolling.

## Checked, and not checked

Checked in Chrome: every section on desktop and at phone size without errors; the single file opened from disk, grains included. An earlier version ran at 60 fps on the owner's laptop.

Sound was measured from rendered audio, not judged by ear.

Not checked: frame rate since the title and lighting changes; a real phone; Safari, Firefox or Edge; hosting on GitHub Pages (not switched on).

Known weak spot: on a phone, ELDEN RING is the hardest title to read, because the ring sits behind it.

## Open

- **Rights.** There is no LICENSE file for the project. The owner asked how to add one and has not yet chosen between "all rights reserved" and an open licence such as MIT, or which name goes on it. Ask before adding. Whatever is chosen cannot cover Elden Ring itself (FromSoftware, Bandai Namco), three.js (MIT) or the fonts (SIL Open Font Licence), whose licences stay beside them.
- This repository is public. Keep personal details out of it.
