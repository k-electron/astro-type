# Galaxy Map journey prototype (#199), parts 1 and 2

Throwaway. It lives on `prototype/galaxy-map-journey` and is never merged. It answers whether the star map from [#194](https://github.com/k-electron/astro-type/issues/194) looks and feels right when it moves.

## Run it

```sh
pnpm install
pnpm exec vite --port=3199 --strictPort
open "http://localhost:3199/?galaxy=first-open"
```

It is a dev build only: `src/screens/App.tsx` mounts it full-window when `import.meta.env.DEV` is set and the URL has `?galaxy=`.

- `?galaxy=<scenario>`: `first-open`, `mid-sector`, `detour-moon`, `one-star-short`, `sector-opens`, `speed-chain`, and part 2's Debriefs: `debrief-waypoint`, `debrief-detour`, `debrief-detour-passed`
- `?chrome=0` hides the scenario switcher (for video recording)
- `?fps=1` shows the frame meter (frame interval and main-thread work over the last 2 s, and the last transition)

Windows from 1280×800 up are the target. Narrower ones aren't.

## Input

- **Enter** presses the Co-pilot's first chip. **Esc** zooms out. **←/→ (↑/↓)** move between Waypoints, or between star systems at galaxy zoom.
- **Space** zooms in at galaxy zoom. This is a prototype addition, because #194 gives the keyboard no zoom-in.
- **Mouse:** click selects (click the selected system to fly in), scroll zooms, drag pans. Click the black hole for Free Flight.
- **Scenario switcher:** **Shift+←/→** or **[ ]**. Plain arrows already move on the map, so the switcher can't use them. You can also use the pill's buttons.
- While any transition plays, keys, clicks and scrolls are dropped, never queued, whatever place shows (the Run included). `__galaxy.state().droppedKeys` counts them.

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

- **Add a transition:** write a method that runs `this.transitions.sequence('name', async (alive) => { ... })`. Inside it, chain `this.transitions.tween(name, ms, t => ...)`, `hold(name, ms)`, `this.fly(...)` or `this.jump(...)`, and return when a step resolves false. The lock holds for the whole sequence, and each named step records its frame stats.
- **Dim the map under a panel:** `scene.dimTo(0.6, 330)`. The dim sits above the map and labels, below the black hole, the Co-pilot portrait and the DOM overlays.
- **Add Debrief scenarios:** add entries to `SCENARIOS` in `scenarios.ts`.
- **Debug API**, on `window.__galaxy`:
  - **Scenarios:** `scenarios`, `setScenario(name)`.
  - **State:** `state()` gives scenario, zoom, sector, Waypoint, camera, zoomMix, busy, running transition names, the Co-pilot line and chips, droppedKeys, viewport and renderer.
  - **Frame stats:** `frames()` is the 2 s meter. `transitionStats()` gives each transition's frames and the worst and p95 interval and work, with `worstAtMs`. `resetTransitionStats()` clears them.
  - **Actions:** `zoomIn()`, `zoomOut()`, `glideTo(n)`, `selectSystem(i)`, `move(±1)`, `pressChip(i)`, `freeFlight()`, `dimTo(a, ms)`.
  - **Part 2 places:** `place()` (map, run, pause, debrief, hangar, analytics, free-flight), `game()` (the real Game's screen, phase, letters typed, Run Time, whether the clock is held), `debrief()` (the panel's model).
  - **Part 2 transitions:** `fly(n?, 'waypoint'|'detour')` (Waypoint → Run), `autoType({ wpm, miss })` (types the Run as key events; resolves when it ends), `pause()`, `resume()`, `abandon()` (Pause → map), `closeDebrief()`, `openHangar()`, `openAnalytics()`, `openFreeFlight()`, `launchFreeFlight()` (presses the real Start button), `closePlace()` (the real Back button's move), `mute(bool)`, `sounds()`.
  - **Screenshots only:** `slowmo(k)` plays every transition k times slower, so a capture lands where it says (frame stats then mean nothing).
  - **Waiting and cost:** `idle()` resolves when no transition plays. `layers()` and `setLayerVisible(name, bool)` let you measure what each layer costs.
- **Screenshots:** `node src/screens/galaxyPrototype/shots.mjs [--gpu] [--fast] [--only=a,b] [--sizes=1280x800,1920x1080] [--dpr=2]`. `--gpu` runs headed Chromium on ANGLE Metal. Headless SwiftShader numbers are much slower than a real GPU and have a ~40 ms floor even with every layer hidden.
- **Part 2's recorder:** `node src/screens/galaxyPrototype/record.mjs [--gpu] [--noshots] [--slow=4] [--only=debriefs,run,hangar,analytics,free-flight] [--sizes=…]`. Frame stats: `--gpu --noshots`. Mid-frame screenshots: `--slow=4` (into `shots/journey/`). It prints a table per size (each transition's p95 and worst frame interval) and the key-drop checks.
