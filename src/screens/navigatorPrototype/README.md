# Navigator suggestions prototype (#193, throwaway)

What the player sees of the Navigator's suggestion, four ways, over one made-up beginner's days 7–10 in the Top row Sector. Never merged: branch `prototype/navigator-suggestions` only.

- `story.ts`: the ten moments (stay on a Waypoint, Detour offered / Run / passed / capped, next Waypoint, easing off, come back tomorrow, "E is holding up", one Star short), each with its Run, suggestion, plan (B) and Navigator line (C, D).
- `variantA.tsx` (A, the next button; D, the button with the Navigator's voice for big moments), `variantB.tsx` (flight plan), `variantC.tsx` (Navigator on comms). `shared.tsx` has the Debrief card, Home and a stand-in Galaxy Map strip.
- Run: `pnpm exec vite --port=3193 --strictPort`, then open `http://localhost:3193/?navigator=D`. Keys: ← → variant, ↑ ↓ moment, H D M screen. `App.tsx` mounts it in dev builds only.

## The walkthrough page

1. `video/one.sh A` (then B, C, D): records the voiced walkthrough with Playwright and `say`, and makes `video/out/<id>.mp4` with Homebrew ffmpeg (`post.py`).
2. `node video/shots.mjs video/out/shots`: a screenshot of every variant × moment × screen.
3. `node video/page.mjs`: writes `video/out/index.html` from `page.template.html` and the recordings' chapter marks.

Published as a private artifact: https://claude.ai/artifact/RnEKXkPEocfaA7K1oWYRZL
