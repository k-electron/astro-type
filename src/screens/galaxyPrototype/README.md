# Galaxy Map journey prototype (#199), parts 1 and 2, and the play-check fixes

Throwaway. It lives on `prototype/galaxy-map-journey` and is never merged. It answers whether the star map from [#194](https://github.com/k-electron/astro-type/issues/194) looks and feels right when it moves.

## Run it

```sh
pnpm install
pnpm exec vite --port=3199 --strictPort
open "http://localhost:3199/?galaxy=first-open"
```

It is a dev build only: `src/screens/App.tsx` mounts it full-window when `import.meta.env.DEV` is set and the URL has `?galaxy=`.

**A playable static page** (no dev server, no query string; for a private web page in an iframe). From the repo root, after an install:

```sh
NODE_ENV=development VITE_GALAXY_STANDALONE=1 ./node_modules/.bin/vite build --base ./ --outDir /tmp/galaxy-playable && python3 -m http.server -d /tmp/galaxy-playable 8000
```

`VITE_GALAXY_STANDALONE=1` mounts the prototype with no `?galaxy=` (it opens on `first-open`); the scenario switcher keeps its state in memory (the address bar and localStorage are optional, and a sandboxed iframe that refuses them is fine). Open `http://localhost:8000/`.

- `?galaxy=<scenario>`: `first-open`, `mid-sector`, `detour-moon`, `one-star-short`, `sector-opens`, `speed-chain`, and part 2's Debriefs: `debrief-waypoint`, `debrief-detour`, `debrief-detour-passed`
- `?chrome=0` hides the scenario switcher (for video recording)
- `?fps=1` shows the frame meter (frame interval and main-thread work over the last 2 s, and the last transition)

Windows from 1280×800 up are the target. Narrower ones aren't.

## Input

- **Enter** presses the Co-pilot's first chip. **Esc** zooms out. **←/→ (↑/↓)** move between Waypoints, or between star systems at galaxy zoom.
- **Space** zooms in at galaxy zoom. This is a prototype addition, because #194 gives the keyboard no zoom-in.
- **Mouse:** click selects (click the selected system to fly in), scroll zooms (one step between the two zoom levels), drag pans on a rubber band (the view follows the hand less and less, so it never reaches empty space) and eases back when you let go. Click the black hole for Free Flight.
- **Scenario switcher:** **Shift+←/→** or **[ ]**. Plain arrows already move on the map, so the switcher can't use them. You can also use the pill's buttons.
- While any transition plays, keys, clicks and scrolls are dropped, never queued, whatever place shows (the Run included). `__galaxy.state().droppedKeys` counts them. The lock starts the moment the game moves (a Run's last key), not on the frame its transition starts, so no key slips in between.

## How long each move holds the input

Measured with real keys and clicks on a real GPU (headed Chromium, ANGLE Metal), from the input to the first frame that takes keys again, the same at 1280×800 and 1920×1080:

| Move | Lock |
|---|---|
| Step between Waypoints (arrow) | ~0.52 s |
| Zoom between galaxy and star system | ~0.97 s |
| Enter (or Fly, or a Debrief chip) → Run | ~0.89 s: one flight from wherever the camera is, the deck forming as it lands |
| A Run's last key → Debrief, Enter live | ~1.16 s: the pull-back, the panel and the Stars overlap; the Stars and Credits flying into the HUD carry on after (they hold no lock) |
| Pause / Resume | ~0.32 s |
| Pause → Back to the map | ~0.83 s |
| Hangar in / out | ~0.80 / ~0.90 s |
| Analytics in / out | ~0.84 / ~0.76 s |
| Free Flight in / out | ~0.84 / ~0.85 s; Start → Run ~0.55 s |
| The opening | ~1.95 s, starting from the stars |
| A Sector opening after the opening (`sector-opens`) | ~2.9 s more, one big moment |

## Part 2: the places beyond the map

Every place runs on the prototype's own **real Game** (`protoGame.ts`): `createGame` with its Save in memory (nothing persists; the Save holds 8 weeks of the made-up beginner's play ending today, so Analytics has content), the real keyboard adapter and a Run-clock frame loop the journey can hold still during a transition. The journey (`journey.ts`) watches the Game's screen and plays the transition from the place showing to the new one, so the real screens' own buttons and Esc play the same transitions.

| Place | How to get there | How back |
|---|---|---|
| **Run** (real HUD, text prompt and PixiJS Action Deck, typing the Waypoint's `sample` through the Free Flight Stage factory) | Enter on a Waypoint (the Co-pilot's first chip), the card's **Fly**, or a Debrief chip | Finish the text: the Debrief. Esc: the Pause Menu |
| **Pause Menu** (the view dims) | Esc during a Run | Esc or **Resume**; **Restart**; **Back to the map** (abandons the Run) |
| **Debrief** (large panel over the dimmed map, the Co-pilot at the side) | The Run's last key, or a Debrief scenario | Esc or **Map**, or the chip **Back to the map**. Enter presses the first chip: the next Run, straight from the Debrief |
| **Hangar** (a turn into the ship's bay; the real Hangar inside) | HUD **Hangar** | Esc or its **Back to Galaxy Map** |
| **Analytics** (the dashboard rises out of the console; today's real Analytics) | HUD **Analytics** | Esc or its **Back to Galaxy Map** |
| **Free Flight** (a fall into the black hole; the real Free Flight screen) | Click the black hole | Esc or its **Back to Galaxy Map**; **Start Free Flight** forms the deck around your text, and its Debrief is a practice one (no Stars) |

**What each place shows while it leaves.** A leaving place's real screens render from a frozen copy of the game's last snapshot (`journey.gameFor(layer)`), so the Hangar's and Analytics' Back buttons keep saying the map's name through their exit, and an abandoned Run's letters and score don't snap to 0 while it fades. The same view of the game calls a Waypoint Run by its Waypoint ("Q and P · Top row") and a Detour Run by its Detour ("E Detour · Run 4 of 5") over the Run and in the Pause Menu, though both fly a Free Flight Stage.

**Credits.** One source: a scenario's Credits are set in the real game too (a Backup import of the same Profile with that number), so the Hangar and the cargo agree; spending in the Hangar updates the cargo, and Credits that land from a Debrief are set in the real game.

**Framing a star system.** The camera frames the selected Waypoint left of centre and a little low, at the largest scale that keeps the whole system (else the sun and two Waypoints either side, else one, else the neighbours) clear of the HUD, the Co-pilot's bubble, the black hole, the prototype's switcher and the card. The card goes right or left of its Waypoint, centred on it or hanging below or above it, whichever the framing found clear (`scene.cardPlace(n)`). Behind a Debrief, the system is framed in the clear area left of the panel. Closing the Debrief glides to the Waypoint the Co-pilot suggests next.

**Smooth first times.** At load, every node of the scene and every texture painted at load are drawn once at alpha 0.002 and the GPU is waited on, so the first flight that shows a thing doesn't upload or compile it (`warmAll`). The AudioContext is made at load and only resumed on the first key (opening it on the first key cost ~90 ms in that flight). The Action Deck's PixiJS Application and the Flight Deck mount once the map is first fully at rest (no flyers either), unseen and inert, so neither the opening nor the first Run pays for them. The bay is painted at load. The map keeps drawing behind the Hangar's bay: a hidden map canvas let the rAF rate drop to 30 fps. Relabelling routes and labels when something opens redraws only what changed.

The three Debrief scenarios open already at the star system (back from a Run). Their Runs are real too: the Waypoint's (or the Detour's) text played through a headless Game by the made-up beginner typist from `tests/shared/beginnerTypist`, so the keyboard and strips show real misses.

- `debrief-waypoint`: Q and P, best 1 ★. This Run's Stars light one by one; the Star that raises the best flies out of the panel into the fuel gauge; the Credits fly into cargo.
- `debrief-detour`: the E Detour's third Run. One box per Run (up to 5), this one filling in. No Stars. On close, the moon gets its third Run mark.
- `debrief-detour-passed`: the fourth Run passes (E at 95% or more). Before → after for E, the bonus Credits fly into cargo, and on close the moon spirals out and away and the Waypoint gets its "E fixed" badge.

A live Run's Stars use the card's bars (90%; 95% and the 2 ★ WPM; 98% and the 3 ★ WPM) over the real Run's numbers. A best that rises updates the map (the next Waypoint opens, the gauge fills) for the session.

**Sound:** one shared set, synthesized with WebAudio (`sound.ts`): a whoosh for every flight, turn, rise and fall, a soft click for every panel, a tick as a Star or Credit lands. The HUD's sound button mutes them. `__galaxy.sounds()` lists what played.

## Files

| File | What it is |
|---|---|
| `GalaxyPrototype.tsx` | React mount and DOM overlays: HUD strip, fuel gauge, cargo, the card pinned to the Waypoint, the Co-pilot bubble, toast, switcher, frame meter |
| `galaxy.css` | The overlays' look |
| `GalaxyScene.ts` | The PixiJS scene: layers, content, camera targets, every transition, input and the debug API |
| `camera.ts` | Camera = the ship. Has the van Wijk smooth zoom-and-pan path (glides, zooms, opening), the jump arc (Sector flights) and the easings |
| `transitions.ts` | The one transition runner. Named tweens and sequences, the input lock, per-transition frame stats, and the 2 s frame meter |
| `starfield.ts` | Far star tile, 3 cycling parallax star layers (the zoom streams stars past), nebulae and motion streaks |
| `textures.ts` | Everything costly, painted once at load: star tiles, suns, spikes, planets, moon, trail, accretion discs, galaxy haze and dust, reticle, Co-pilot holo |
| `path.ts` / `path.json` | The 9 Sectors and 51 Waypoints from `prototype/path-outline`, gates (2 ★ per Waypoint of the Sector before), and the galaxy and system layout |
| `scenarios.ts` | The made-up Profiles (plain objects) and the map's read-only rules (open, locked, focus) |
| `shots.mjs` / `moments.mjs` | Playwright: screenshots of every scenario and frame stats, and frames through the big moments plus the key-drop check |
| `journey.ts` | Part 2: the places beyond the map and every transition to and from them, driven by the real Game's screen |
| `places.tsx` | Part 2: the React layers: the real Flight Deck, the Pause Menu, the Debrief panel, the bay with the real Hangar, the console with the real Analytics, the black hole with the real Free Flight |
| `protoGame.ts` | Part 2: the prototype's real Game (memory Save, held frame loop, keyboard), the Run texts, the made-up Runs played for real, the Star rule |
| `bay.ts` | Part 2: the ship's bay, painted once into a canvas when the Hangar opens |
| `sound.ts` | Part 2: the transition sounds |
| `journey.css` | Part 2: the places' look |
| `record.mjs` | Part 2: Playwright: drives every transition and Debrief, screenshots, frame stats per transition, key-drop checks |

## Extending

- **Add a transition:** write a method that runs `this.transitions.sequence('name', async (alive) => { ... })`. Inside it, chain `this.transitions.tween(name, ms, t => ...)`, `hold(name, ms)`, `this.fly(...)` or `this.jump(...)`, and return when a step resolves false. The lock holds for the whole sequence, and each named step records its frame stats. Run steps side by side (`Promise.all`) to overlap them. `transitions.free(name, ms, t => ...)` is a tween that holds no lock (something still settling once the place is live).
- **Dim the map under a panel:** `scene.dimTo(0.6, 330)`. The dim sits above the map and labels, below the black hole, the Co-pilot portrait and the DOM overlays.
- **Add Debrief scenarios:** add entries to `SCENARIOS` in `scenarios.ts`.
- **Debug API**, on `window.__galaxy`:
  - **Scenarios:** `scenarios`, `setScenario(name)`.
  - **State:** `state()` gives scenario, zoom, sector, Waypoint, camera, zoomMix, busy, running transition names, the Co-pilot line and chips, droppedKeys, viewport and renderer.
  - **Frame stats:** `frames()` is the 2 s meter. `transitionStats()` gives each transition's frames and the worst and p95 interval and work, with `worstAtMs` and `head` (its first ten frame intervals). `resetTransitionStats()` clears them. A frame's time is its rAF timestamp, except the first after a long task at load, whose timestamp is stale (it read as a 100 ms first frame of the opening that the eye never saw).
  - **Framing:** `lastFrame()` says how the last star-system framing went (`kept`: 0 the whole system clear, 1 two Waypoints either side, 2 one, 3 no sun, 4 nothing; `s` the share of full scale; the card's `side` and `hang`).
  - **Actions:** `zoomIn()`, `zoomOut()`, `glideTo(n)`, `selectSystem(i)`, `move(±1)`, `pressChip(i)`, `freeFlight()`, `dimTo(a, ms)`.
  - **Part 2 places:** `place()` (map, run, pause, debrief, hangar, analytics, free-flight), `game()` (the real Game's screen, phase, letters typed, Run Time, whether the clock is held), `debrief()` (the panel's model).
  - **Part 2 transitions:** `fly(n?, 'waypoint'|'detour')` (Waypoint → Run), `autoType({ wpm, miss })` (types the Run as key events; resolves when it ends), `pause()`, `resume()`, `abandon()` (Pause → map), `closeDebrief()`, `openHangar()`, `openAnalytics()`, `openFreeFlight()`, `launchFreeFlight()` (presses the real Start button), `closePlace()` (the real Back button's move), `mute(bool)`, `sounds()`.
  - **Screenshots only:** `slowmo(k)` plays every transition k times slower, so a capture lands where it says (frame stats then mean nothing).
  - **Waiting and cost:** `idle()` resolves when no transition plays. `layers()` and `setLayerVisible(name, bool)` let you measure what each layer costs.
- **Screenshots:** `node src/screens/galaxyPrototype/shots.mjs [--gpu] [--fast] [--only=a,b] [--sizes=1280x800,1920x1080] [--dpr=2]`. `--gpu` runs headed Chromium on ANGLE Metal. Headless SwiftShader numbers are much slower than a real GPU and have a ~40 ms floor even with every layer hidden.
- **Part 2's recorder:** `node src/screens/galaxyPrototype/record.mjs [--gpu] [--noshots] [--slow=4] [--only=debriefs,run,hangar,analytics,free-flight] [--sizes=…]`. Frame stats: `--gpu --noshots`. Mid-frame screenshots: `--slow=4` (into `shots/journey/`). It prints a table per size (each transition's p95 and worst frame interval) and the key-drop checks.

## Cloudflare preview

`preview/deploy.sh` builds the standalone prototype and deploys it to its own Worker, https://astro-type-galaxy-prototype.k-electron.workers.dev. It needs a local `wrangler login`, and it never touches the production Worker `astro-type`. Add `?galaxy=<scenario>` to open a given scenario. To take it down, run `pnpm exec wrangler delete --name astro-type-galaxy-prototype`.
