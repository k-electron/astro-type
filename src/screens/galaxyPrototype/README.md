# Galaxy Map journey prototype (#199), part 1

Throwaway. It lives on `prototype/galaxy-map-journey` and is never merged. It answers whether the star map from [#194](https://github.com/k-electron/astro-type/issues/194) looks and feels right when it moves.

## Run it

```sh
pnpm install
pnpm exec vite --port=3199 --strictPort
open "http://localhost:3199/?galaxy=first-open"
```

It is a dev build only: `src/screens/App.tsx` mounts it full-window when `import.meta.env.DEV` is set and the URL has `?galaxy=`.

- `?galaxy=<scenario>`: `first-open`, `mid-sector`, `detour-moon`, `one-star-short`, `sector-opens`, `speed-chain`
- `?chrome=0` hides the scenario switcher (for video recording)
- `?fps=1` shows the frame meter (frame interval and main-thread work over the last 2 s, and the last transition)

Windows from 1280×800 up are the target. Narrower ones aren't.

## Input

- **Enter** presses the Co-pilot's first chip. **Esc** zooms out. **←/→ (↑/↓)** move between Waypoints, or between star systems at galaxy zoom.
- **Space** zooms in at galaxy zoom. This is a prototype addition, because #194 gives the keyboard no zoom-in.
- **Mouse:** click selects (click the selected system to fly in), scroll zooms, drag pans. Click the black hole for Free Flight; for now it only shows a stub message.
- **Scenario switcher:** **Shift+←/→** or **[ ]**. Plain arrows already move on the map, so the switcher can't use them. You can also use the pill's buttons.
- While any transition plays, keys, clicks and scrolls are dropped, never queued. `__galaxy.state().droppedKeys` counts them.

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

## For part 2

- **Add a transition:** write a method that runs `this.transitions.sequence('name', async (alive) => { ... })`. Inside it, chain `this.transitions.tween(name, ms, t => ...)`, `hold(name, ms)`, `this.fly(...)` or `this.jump(...)`, and return when a step resolves false. The lock holds for the whole sequence, and each named step records its frame stats.
- **Dim the map under a panel:** `scene.dimTo(0.6, 330)`. The dim sits above the map and labels, below the black hole, the Co-pilot portrait and the DOM overlays.
- **Add Debrief scenarios:** add entries to `SCENARIOS` in `scenarios.ts`.
- **Debug API**, on `window.__galaxy`:
  - **Scenarios:** `scenarios`, `setScenario(name)`.
  - **State:** `state()` gives scenario, zoom, sector, Waypoint, camera, zoomMix, busy, running transition names, the Co-pilot line and chips, droppedKeys, viewport and renderer.
  - **Frame stats:** `frames()` is the 2 s meter. `transitionStats()` gives each transition's frames and the worst and p95 interval and work, with `worstAtMs`. `resetTransitionStats()` clears them.
  - **Actions:** `zoomIn()`, `zoomOut()`, `glideTo(n)`, `selectSystem(i)`, `move(±1)`, `pressChip(i)`, `freeFlight()`, `dimTo(a, ms)`.
  - **Waiting and cost:** `idle()` resolves when no transition plays. `layers()` and `setLayerVisible(name, bool)` let you measure what each layer costs.
- **Screenshots:** `node src/screens/galaxyPrototype/shots.mjs [--gpu] [--fast] [--only=a,b] [--sizes=1280x800,1920x1080] [--dpr=2]`. `--gpu` runs headed Chromium on ANGLE Metal. Headless SwiftShader numbers are much slower than a real GPU and have a ~40 ms floor even with every layer hidden.
