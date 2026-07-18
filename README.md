<div align="center">

<img src="assets/og.png" width="560" alt="DIJA Technologies">

# dija-technologies.com

**An immersive 3D studio website — 27 project panels wrapped around a rotating
WebGL carousel. Hand-rolled Three.js, plain HTML/CSS/JS, no framework, no build
step.**

**Live: [dija-technologies.com](https://dija-technologies.com)** *(best with sound on)*

</div>

---

## What it is

The whole site is one 3D scene. Project panels — games, apps, dashboards, tools —
float around a glowing centre logo on a slowly turning carousel. Drag to spin it,
tap a panel to fly the camera in and open it. Category filters dim everything
except the matching panels. An ambient soundtrack and a synth-lit environment do
the rest.

There is no React, no bundler, no build pipeline. `index.html` + `main.js` +
`style.css`, with Three.js 0.160 vendored and wired through an import map:

```html
<script type="importmap">
  { "imports": { "three": "/vendor/three-0.160.0/build/three.module.min.js" } }
</script>
```

Clone it, serve the folder, and it runs.

---

## How it works

### The carousel is a helix

Each of the 27 panels gets a fixed slot angle around a vertical cylinder, with a
slight vertical climb so the ring reads as a gentle spiral rather than a flat
disc. Placement is three lines of trigonometry:

```js
const theta = (i / PANEL_COUNT) * Math.PI * 2 * CYL_TURNS;
const py    = (i / (PANEL_COUNT - 1) - 0.5) * CYL_HEIGHT;
g.position.set(Math.sin(theta) * CYL_RADIUS, py, Math.cos(theta) * CYL_RADIUS);
g.rotation.set(0, theta, 0); // face radially outward
```

Spinning the carousel never moves the panels — the camera orbits, and each
panel's fixed `theta` is what the snap-to-front logic aims at. Every panel also
carries a random `phase`, `speed` and `amp`, so the ring breathes idly instead
of sitting frozen.

### Picking a panel is a raycast

Screen taps are converted to a ray from the camera; whatever panel group the ray
hits first is the one you opened:

```js
raycaster.setFromCamera(pointer, camera);
const hits = raycaster.intersectObjects(group.children, true);
```

### Drag vs tap — the bug that shipped twice

The hardest problem in the file is not the 3D. It is deciding whether a touch
was a *tap* (open the panel) or a *drag* (spin the carousel).

The first version summed pointer movement — and phones broke. A touch screen
fires a stream of `pointermove` events even under a perfectly still finger, and
each event re-added the full offset from the touch-down point, so a 3-pixel
jittery tap "moved" 30+ pixels and was judged a drag. Panels became unopenable
on phones — while desktop, where a resting mouse fires nothing, never showed
the bug at all.

The fix, straight from the source:

```js
// FARTHEST the finger/mouse strayed from where it went down — NOT a running
// sum. [...] A mouse sits still and fires none, which is why desktop never
// showed it.
moved = Math.max(moved, Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY));

// A drag begins HERE, once the finger has actually travelled — not on touch-down.
if (!dragging && moved > DRAG_SLOP) { dragging = true; /* ... */ }
```

A press that ends without ever crossing `DRAG_SLOP` is a tap. A drag also feeds
`spinVel`, so releasing a flick lets the carousel coast on inertia.

### The tests exist because that bug shipped twice

[`tests/`](tests/) holds three headless-browser tests — desktop click, touch
tap, mobile chat — written after the touch bug reached production twice: once
by not testing on touch at all, and once with a harness that could not see the
real bug. The [tests/README.md](tests/README.md) documents both failure modes
before it documents the tests, so a green run is never trusted blindly again.

---

## Run it locally

No dependencies to install:

```bash
python -m http.server 5500
# open http://localhost:5500
```

| | |
|---|---|
| 3D | Three.js 0.160 (vendored, import map — no bundler) |
| Code | ~1,900 lines `main.js`, plain ES modules |
| UI pages | services, tools hub, and four free-tool front-ends |
| Music | Kevin MacLeod · CC BY — see [CREDITS.txt](CREDITS.txt) |

> The live deployment also runs a few server-backed features — the AI chat
> assistant, lead capture, analytics — as separate self-hosted Python services
> behind nginx. Those live outside this repo, so the API-backed pages are
> front-ends only here.

---

## Layout

```
index.html        intro overlay, importmap, page shell
main.js           the whole 3D experience: scene, carousel, camera,
                  input (drag/tap/inertia), filters, panel overlays
style.css         2D chrome: nav, overlays, chat UI, free-tool pages
feedback.js       lead-capture widget
check/ compare/   free-tool front-ends (Website Report Card, site-vs-site
watch/ uptime/    comparison, price watcher, uptime guard)
tests/            headless browser tests for the input bugs that shipped
vendor/           Three.js 0.160, vendored
assets/ audio/    textures, panel art, CC-BY soundtrack
```

---

Built by **Amir Fouad** — [dija-technologies.com](https://dija-technologies.com) ·
Also on GitHub: [cube-crash](https://github.com/amirfouad-dev/cube-crash), an
Android puzzle game with a pure-Kotlin engine and a test suite that plays it.
