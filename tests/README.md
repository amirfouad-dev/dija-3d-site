# Browser tests for the 3D site

These exist because the mobile "panels won't open" bug got shipped **twice** —
once by writing code without testing it on touch, and once by testing it with a
harness that couldn't see the real bug. Read the two rules before trusting a
green run.

## Run them

```
npm install puppeteer-core          # once, anywhere; these use your real Chrome
node touch-tap.test.mjs             # against http://localhost:5500 (dev server)
node touch-tap.test.mjs https://dija-technologies.com    # against production
```

`python -m http.server 5500 --directory dija-studios-3d` starts the dev server
(or the `nebula` config in `.claude/launch.json`).

| file | what it proves |
|---|---|
| `touch-tap.test.mjs` | a real finger tap opens a panel (0/4/8/12/15px thumb wander), and a real 80px swipe does NOT |
| `desktop-click.test.mjs` | a real mouse click still opens a panel, a 90px drag still only spins, the desktop ask bar is still open and the launcher still hidden |
| `mobile-chat.test.mjs` | the phone chat launcher opens a full-width sheet, the bar fits, the input is 16px (no iOS zoom) |

## Rule 1 — synthesised PointerEvents are a TRAP

`canvas.dispatchEvent(new PointerEvent("pointerup", …))` does **not** generate the
trailing `click` that a real tap produces. The worst bug in this file's history —
the panel opening and then instantly closing itself, because the tap's own click
landed on the overlay backdrop that had just appeared under the finger — was
**completely invisible** to a synthetic-event test. It went green while the phone
stayed broken.

**Use `page.touchscreen.touchStart/move/end`.** It goes through CDP, so Chrome
generates the true native sequence, click and all.

## Rule 2 — aim at the panel CENTROID, not the first raycast hit

The first point a scan finds is a panel **edge**. The panels bob gently, so an edge
slides out from under a parked finger and the tap misses — which looks exactly like
a product bug and will send you chasing a phantom. Scan a grid, group the hits by
panel title, and tap the centre of the biggest group. Then park the pointer there
and let the camera parallax settle *before* tapping.

## Rule 3 — always run it against production FIRST, as a control

Watching the live site **fail** the exact assertion your fixed build **passes** is
the difference between a diagnosis and a guess. It also re-proves the deploy landed
when you run it again afterwards. (The last fix: live-before 0/5 taps, fixed 5/5.)

## Why not the Claude preview browser?

Its tab runs backgrounded, so `requestAnimationFrame` never fires, the WebGL scene
is never rendered, and any hit-test against it is meaningless — not slow, *wrong*.
Headless Chrome runs the render loop. See `PROGRESS.md`.
