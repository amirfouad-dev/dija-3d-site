import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

/* ---------------------------------------------------------------
   NEBULA — Active-Theory-style immersive panel field
--------------------------------------------------------------- */

const canvas = document.getElementById("scene");
// coarse-pointer / small screens: lighter rendering (perf) + touch-oriented UI
const isTouch = window.matchMedia("(max-width: 720px), (pointer: coarse)").matches;
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !isTouch,
  powerPreference: "high-performance",
});
// desktop: render at a flat 2x (full supersampling → maximum edge sharpness +
// crisp screenshots, esp. now DoF is off). Mobile capped at 1.5x for performance.
renderer.setPixelRatio(isTouch ? Math.min(window.devicePixelRatio, 1.5) : 2);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;

const scene = new THREE.Scene();
// "deep twilight" atmosphere — lifted from near-black so the dark reads rich, not empty
const ATMOS = 0x110b28; // base sky/fog colour (deep violet-indigo). Darker: 0x0a0618, lighter: 0x181040
scene.background = new THREE.Color(ATMOS);
scene.fog = new THREE.FogExp2(ATMOS, 0.012); // panels now fade into colour instead of black

const camera = new THREE.PerspectiveCamera(
  55,
  window.innerWidth / window.innerHeight,
  0.1,
  200
);
camera.position.set(0, 0, 60); // starts far → flies in toward the carousel

/* Environment for reflections */
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

/* ---------------- Lighting ---------------- */
scene.add(new THREE.AmbientLight(0x404060, 0.6));

const key = new THREE.DirectionalLight(0xffffff, 0.55);
key.position.set(5, 8, 10);
scene.add(key);

// Kept gentle + pushed outside the ring so panels don't blow out passing them
// (secondary trim to the specular fix: these feed the diffuse + point-light highlight)
const magenta = new THREE.PointLight(0xff5bc4, 11, 90);
magenta.position.set(-22, -6, 12);
scene.add(magenta);

const violet = new THREE.PointLight(0x3a66ff, 12, 90);
violet.position.set(20, 12, -10);
scene.add(violet);

const teal = new THREE.PointLight(0x39c6ff, 8, 90);
teal.position.set(0, -18, -22);
scene.add(teal);

/* ---------------- Nebula wash (background atmosphere) ----------------
   Huge, ultra-soft glow sprites far behind the carousel: colour clouds the
   panels fade into. fog:false so distance doesn't grey them out.
   Tuning: NEB defs below (position / scale / colour / opacity). */
const nebulaSprites = [];
(function buildNebula() {
  const makeGlowTex = (r, g, b) => {
    const S = 256;
    const cv = document.createElement("canvas");
    cv.width = S; cv.height = S;
    const cx = cv.getContext("2d");
    const grad = cx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grad.addColorStop(0, `rgba(${r},${g},${b},0.85)`);
    grad.addColorStop(0.35, `rgba(${r},${g},${b},0.35)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    cx.fillStyle = grad;
    cx.fillRect(0, 0, S, S);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const NEB = [
    // [x, y, z, scale, rgb, opacity, drift-phase]
    [0, 2, -60, 95, [255, 43, 214], 0.14, 0.0],   // magenta halo behind the planet
    [48, 22, -75, 120, [58, 102, 255], 0.12, 1.7], // deep blue, upper right
    [-52, -18, -80, 110, [0, 190, 220], 0.09, 3.4], // teal, lower left
    [-34, 28, -85, 95, [122, 91, 255], 0.10, 5.1],  // violet, upper left
  ];
  NEB.forEach(([x, y, z, s, rgb, op, ph]) => {
    const mat = new THREE.SpriteMaterial({
      map: makeGlowTex(rgb[0], rgb[1], rgb[2]),
      transparent: true,
      opacity: op,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.setScalar(s);
    sp.renderOrder = -5;
    sp.userData = { baseX: x, baseY: y, baseOp: op, phase: ph };
    nebulaSprites.push(sp);
    scene.add(sp);
  });
})();

/* ---------------- Projects ---------------- */
const catColors = {
  games: ["#050018", "#00b3c8", "#ff2bd6"], // cyan → magenta (the game)
  apps: ["#04101f", "#1f6bff", "#00e0ff"], // blue → cyan
  design: ["#14041f", "#ff2bd6", "#7a5bff"], // magenta → violet
  solutions: ["#02140c", "#00e676", "#00e0ff"], // green → cyan (business software)
  tools: ["#191104", "#ffb300", "#ff6d00"], // amber → orange (free tools)
  studio: ["#1a0510", "#ff4d6d", "#ff9d3d"], // rose → orange (brand)
  contact: ["#1f0708", "#ff9d3d", "#ff2bd6"], // orange → magenta
};
const catTints = {
  games: 0x00f0ff,
  apps: 0x3aa0ff,
  design: 0xff2bd6,
  solutions: 0x00e676,
  tools: 0xffb300,
  studio: 0xff4d6d,
  contact: 0xff9d3d,
};
const catLabels = {
  games: "GAME",
  apps: "MOBILE APP",
  design: "UI / UX",
  solutions: "SOFTWARE SOLUTION",
  tools: "FREE TOOL",
  studio: "STUDIO",
  contact: "GET IN TOUCH",
};

const DEMO = "assets/cube-crash/demo.html";
const CC_DESC =
  "A neon-cyberpunk block puzzle. Drag energy cubes onto the 8×8 power grid, crash full lines in a blaze of light, and chain clears to push your combo to the limit. Free, offline, no ads.";

const projects = [
  {
    title: "CUBE CRASH",
    cat: "games",
    orient: "land",
    image: "assets/cube-crash/cover.png",
    tagline: "Crash the cubes. Chain the surge.",
    desc: CC_DESC,
    tags: ["Puzzle", "Neon", "Offline", "No Ads"],
    features: [
      "Combo heat meter — chain clears up to ×3 score",
      "Screen shake, particles & slow-mo on big crashes",
      "Synthwave soundtrack that climbs the scale",
      "3 fresh missions every day + streak rewards",
      "8 unlockable visual themes — all earned by playing",
      "Haptic feedback tuned to every placement",
    ],
    cta: { label: "PLAY DEMO", href: DEMO },
  },
  {
    title: "CUBE CRASH",
    cat: "games",
    orient: "land",
    image: "assets/cube-crash-feature-graphic.png",
    tagline: "Neon block puzzle · Android",
    desc: "Our flagship title — built for one-handed play, buttery 60fps, juicy haptics and a synthwave pulse.",
    tags: ["Flagship", "Android", "60 FPS"],
    cta: { label: "PLAY DEMO", href: DEMO },
  },
  {
    title: "CUBE CRASH",
    cat: "games",
    orient: "port",
    image: "assets/cube-crash/shots/01.png",
    tagline: "×3 combo in action",
    desc: "The 8×8 grid mid-combo. Every line you crash charges the heat meter — keep the chain alive to multiply your score.",
    cta: { label: "PLAY DEMO", href: DEMO },
  },
  {
    title: "CUBE CRASH",
    cat: "games",
    orient: "port",
    image: "assets/cube-crash/shots/02.png",
    tagline: "Drag · place · crash",
    desc: "The piece generator mathematically guarantees every hand it deals can be placed. If you lose, it was the plan — not the deck.",
    cta: { label: "PLAY DEMO", href: DEMO },
  },
  {
    title: "CUBE CRASH",
    cat: "games",
    orient: "port",
    image: "assets/cube-crash/shots/03.png",
    tagline: "8 unlockable themes",
    desc: "Earn new visual themes just by playing — no purchases. Each one restyles the whole neon board.",
    cta: { label: "PLAY DEMO", href: DEMO },
  },
  {
    title: "CUBE CRASH",
    cat: "games",
    orient: "port",
    image: "assets/cube-crash/shots/04.png",
    tagline: "Truly free · truly private",
    desc: "No ads, no in-app purchases, no account. Works 100% offline — the app doesn't even request internet permission.",
    cta: { label: "PLAY DEMO", href: DEMO },
  },
  {
    title: "MOBILE GAMES",
    cat: "games",
    orient: "land",
    tagline: "Android · iOS",
    desc: "From arcade hits to deep experiences — designed, built and tuned for Android and iOS.",
  },
  {
    title: "MOBILE APPS",
    cat: "apps",
    orient: "land",
    tagline: "Fast · beautiful · reliable",
    desc: "Fast, beautiful, reliable apps engineered with modern tooling and pixel-perfect UI.",
  },
  {
    title: "UI / UX DESIGN",
    cat: "design",
    orient: "land",
    tagline: "Motion · feel · flow",
    desc: "Interfaces people love to touch. Motion, feel and flow crafted down to the last frame.",
  },
  {
    title: "HEAVY MACHINERY DISPATCH",
    cat: "solutions",
    orient: "land",
    image: "assets/machinery/dashboard.webp",
    tagline: "A machine-hunting employee that never sleeps.",
    desc: "An end-to-end sourcing & trading platform built for a heavy-equipment trading company: it watches machinery marketplaces across four continents around the clock, alerts the team on Telegram the second a wanted machine appears, and manages every deal from first contact to final profit. All data shown is demo data.",
    tags: ["Automation", "Real-time Alerts", "Web Platform"],
    features: [
      "24/7 harvesting from 6 marketplaces on 4 continents",
      "Exact-catalog filter — rejects parts, manuals & look-alikes",
      "Instant Telegram dispatch, round-robin to the team",
      "Geo-blocked listings mirrored to the client's own server",
      "Nine-stage deal pipeline with close-rate analytics",
      "Role-based access — profit is manager-only",
    ],
    cta: { label: "READ THE CASE STUDY", href: "/solutions/machinery-dispatch/" },
  },
  {
    title: "GLOBAL SOURCING ENGINE",
    cat: "solutions",
    orient: "land",
    image: "assets/machinery/sourcing.webp",
    tagline: "Blocked websites, unblocked",
    desc: "Key European marketplaces geo-block the client's region — so the platform mirrors every listing: photos and seller contacts are re-hosted on the client's own server, viewable anywhere on their own dashboard.",
    tags: ["Web Harvesting", "Mirroring"],
    cta: { label: "READ THE CASE STUDY", href: "/solutions/machinery-dispatch/" },
  },
  {
    title: "THE PROFIT ENGINE",
    cat: "solutions",
    orient: "land",
    image: "assets/machinery/finance.webp",
    tagline: "From four currencies to one truth",
    desc: "Purchase price, freight, customs, clearance and repairs — converted across currencies into exact EGP cost, margin and profit per machine. Buyers, installments, expenses and commissions roll up to one number: the company's true net.",
    tags: ["Finance", "Analytics"],
    cta: { label: "READ THE CASE STUDY", href: "/solutions/machinery-dispatch/" },
  },
  {
    title: "BUILT FOR THE FIELD",
    cat: "solutions",
    orient: "port",
    image: "assets/machinery/mobile-mywork.webp",
    tagline: "The whole business, in a pocket",
    desc: "Operators claim machines and move deals from their phones; managers watch profit, receivables and new finds from anywhere. One tap to call a buyer who owes money.",
    tags: ["Mobile-first"],
    cta: { label: "READ THE CASE STUDY", href: "/solutions/machinery-dispatch/" },
  },
  {
    title: "MINI PUPPY EG",
    cat: "solutions",
    orient: "land",
    image: "assets/minipuppy/hero.webp",
    tagline: "A boutique pet-import business, live on the web",
    desc: "A complete commerce site built for a premium pet-import service in Egypt: live inventory of pedigree puppies, exotic birds and Persian kittens, a custom sourcing request form, WhatsApp-first contact, testimonials and FAQs — designed, built and launched by DIJA, and running in production today.",
    tags: ["Live Site", "E-commerce", "SEO"],
    features: [
      "Live inventory — puppies, birds & cats with real pricing in EGP",
      "Per-pet spec cards: age, health, passport, pedigree & microchip",
      "Custom sourcing form for breed requests from EU kennels",
      "WhatsApp-first funnel tuned for the Egyptian market",
      "Verified testimonials + FAQ built to earn high-trust purchases",
      "SEO-ready structure — ranks for pedigree imports in Egypt",
    ],
    cta: { label: "VISIT THE LIVE SITE", href: "https://minipuppyeg.com" },
  },
  {
    title: "LIVING INVENTORY",
    cat: "solutions",
    orient: "land",
    image: "assets/minipuppy/puppies.webp",
    tagline: "Filterable pet cards with real-time pricing",
    desc: "Every animal gets a rich card — origin country, age, gender, health status, passport and certification badges — with breed-group filters and a one-tap reserve flow that lands in WhatsApp.",
    tags: ["Product Cards", "Filters"],
    cta: { label: "VISIT THE LIVE SITE", href: "https://minipuppyeg.com" },
  },
  {
    title: "TRUST, ENGINEERED",
    cat: "solutions",
    orient: "land",
    image: "assets/minipuppy/process.webp",
    tagline: "A 4-step import journey, made transparent",
    desc: "Importing a pet is a high-trust purchase — so the site walks buyers through vet checks, papers, climate-controlled flights and hand delivery, then backs it with verified customer stories and a legal FAQ.",
    tags: ["UX Writing", "Conversion"],
    cta: { label: "VISIT THE LIVE SITE", href: "https://minipuppyeg.com" },
  },
  {
    title: "POCKET STOREFRONT",
    cat: "solutions",
    orient: "port",
    image: "assets/minipuppy/mobile.webp",
    tagline: "Mobile-first for a WhatsApp-first market",
    desc: "Most visitors arrive on a phone straight from WhatsApp or Instagram — the whole storefront is built for one thumb: browse, filter and reserve without ever pinching the screen.",
    tags: ["Responsive"],
    cta: { label: "VISIT THE LIVE SITE", href: "https://minipuppyeg.com" },
  },
  {
    title: "WEBSITE REPORT CARD",
    cat: "tools",
    orient: "land",
    image: "assets/tools/check.webp",
    tagline: "Grade any website A–F in 10 seconds",
    desc: "Paste a site, get an instant graded report across 14 checks — speed, mobile, security, Google visibility and how the link looks on WhatsApp. Free forever, no signup. Every check you see in this portfolio, productized.",
    tags: ["Free", "No Signup", "14 Checks"],
    cta: { label: "TRY IT FREE", href: "/check/" },
  },
  {
    title: "YOUR SITE VS. THEIRS",
    cat: "tools",
    orient: "land",
    image: "assets/tools/compare.webp",
    tagline: "Two sites enter. One verdict.",
    desc: "Put your website head-to-head against any competitor: 14 checks each, a winner-takes-all verdict, and a table showing exactly where the loser bleeds visitors. Share the battle result on WhatsApp with one tap.",
    tags: ["Free", "Head-to-Head"],
    cta: { label: "START A BATTLE", href: "/compare/" },
  },
  {
    title: "PRICE & STOCK WATCHER",
    cat: "tools",
    orient: "land",
    image: "assets/tools/watch.webp",
    tagline: "A robot that hunts prices for you",
    desc: "Paste any product link. Our robot watches it day and night and sends you a Telegram message the second the price drops or it's back in stock. The same engine that powers our machinery-sourcing platform — free for everyone.",
    tags: ["Telegram", "Automation"],
    cta: { label: "WATCH A PRODUCT", href: "/watch/" },
  },
  {
    title: "UPTIME GUARD",
    cat: "tools",
    orient: "land",
    image: "assets/tools/uptime.webp",
    tagline: "Know the second your website dies",
    desc: "Most owners find out their site is down from an angry customer. Ours find out in five minutes, on Telegram — and again the moment it's back, with the downtime counted. Free monitoring, up to 3 sites per person.",
    tags: ["Telegram", "Monitoring"],
    cta: { label: "GUARD MY SITE", href: "/uptime/" },
  },
  {
    title: "THE STUDIO",
    cat: "studio",
    orient: "land",
    tagline: "Who we are",
    // The founder credit is deliberately a quiet line, not the headline. Dija sells
    // as a STUDIO — the moment the site reads "hi, I'm a freelance developer", an
    // agency prices it like a freelancer. Human present, not centre stage.
    desc: "DIJA TECHNOLOGIES is an independent studio crafting mobile games, apps and custom software solutions. We believe small teams with big obsessions build the most memorable experiences — every pixel, every frame, every interaction matters. Founded and led by Amir Fouad, in Cairo.",
    cta: { label: "AMIR ON LINKEDIN", href: "https://www.linkedin.com/in/amir-mohamed-34021622" },
  },
  {
    title: "2+ GAMES",
    cat: "studio",
    orient: "land",
    tagline: "Shipped in-house",
    desc: "Games shipped and counting — designed, coded and polished entirely in-house.",
  },
  {
    title: "1000+ DOWNLOADS",
    cat: "studio",
    orient: "land",
    tagline: "And climbing",
    desc: "Players around the world have downloaded DIJA titles. Thank you — the best is yet to come.",
  },
  {
    title: "OFFLINE · NO ADS",
    cat: "games",
    orient: "land",
    tagline: "Player-first",
    desc: "No ads. No in-app purchases. No account. No pay-to-win. Our games respect your time and your data.",
  },
  {
    title: "CLASSIFIED",
    cat: "games",
    orient: "land",
    tagline: "In development",
    desc: "Something new is taking shape inside the studio. Bigger worlds, sharper tech, the same obsession with quality. Stay tuned — it'll be worth the wait.",
    tags: ["Coming Soon"],
  },
  {
    title: "START A PROJECT",
    cat: "contact",
    orient: "land",
    tagline: "Get in touch",
    desc: "Have an idea for a game or an app — or want to work with us? We answer fast.",
    contact: true,
  },
];

/* ---------------- Panel textures (real images + procedural) ---------------- */
function wrapLines(ctx, text, maxW) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function makeScreenTexture(project) {
  const portrait = project.orient === "port";
  const c = document.createElement("canvas");
  const TEX = isTouch ? 1 : 3; // supersample panel art on desktop → crisp even when focused up close
  c.width = (portrait ? 360 : 512) * TEX;
  c.height = (portrait ? 560 : 288) * TEX;
  const ctx = c.getContext("2d");

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();

  function paint(img) {
    const W = c.width;
    const H = c.height;
    const p = catColors[project.cat] || catColors.games;
    ctx.clearRect(0, 0, W, H);

    // base gradient
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, p[0]);
    g.addColorStop(0.55, p[1]);
    g.addColorStop(1, p[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    if (img) {
      // cover-fit the real screenshot / art, centred
      const s = Math.max(W / img.width, H / img.height);
      const iw = img.width * s;
      const ih = img.height * s;
      ctx.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih);
      // legibility scrims top + bottom
      const top = ctx.createLinearGradient(0, 0, 0, H * 0.26);
      top.addColorStop(0, "rgba(3,0,20,0.7)");
      top.addColorStop(1, "rgba(3,0,20,0)");
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, W, H * 0.26);
      const bot = ctx.createLinearGradient(0, H * 0.55, 0, H);
      bot.addColorStop(0, "rgba(3,0,20,0)");
      bot.addColorStop(1, "rgba(3,0,20,0.95)");
      ctx.fillStyle = bot;
      ctx.fillRect(0, H * 0.55, W, H * 0.45);
    } else {
      for (let i = 0; i < 5; i++) {
        const rg = ctx.createRadialGradient(
          Math.random() * W, Math.random() * H, 0,
          Math.random() * W, Math.random() * H, 120 + Math.random() * 140
        );
        rg.addColorStop(0, "rgba(255,255,255,0.12)");
        rg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);
      }
    }

    const pad = W * 0.07;
    // category tag (top-left)
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.font = `700 ${Math.round(W * 0.038)}px 'Space Grotesk', sans-serif`;
    ctx.fillText((catLabels[project.cat] || "").toUpperCase(), pad, H * 0.12);

    if (img) {
      // the image carries the visual — add only a caption at the bottom
      if (project.tagline) {
        ctx.fillStyle = "#ffffff";
        const cs = W * 0.06;
        ctx.font = `600 ${Math.round(cs)}px 'Space Grotesk', sans-serif`;
        const lines = wrapLines(ctx, project.tagline, W - pad * 2);
        let y = H - pad - (lines.length - 1) * cs * 1.05;
        for (const ln of lines) {
          ctx.fillText(ln, pad, y);
          y += cs * 1.05;
        }
      }
    } else {
      // gradient panel → big title + tagline
      ctx.fillStyle = "#ffffff";
      const tsize = Math.round(W * 0.11);
      ctx.font = `700 ${tsize}px 'Space Grotesk', sans-serif`;
      const lines = wrapLines(ctx, project.title, W - pad * 2);
      let y = H * 0.52 - (lines.length - 1) * tsize * 1.02;
      for (const ln of lines) {
        ctx.fillText(ln, pad, y);
        y += tsize * 1.02;
      }
      if (project.tagline) {
        ctx.fillStyle = "rgba(255,255,255,0.72)";
        ctx.font = `500 ${Math.round(W * 0.045)}px 'Space Grotesk', sans-serif`;
        ctx.fillText(project.tagline, pad, y + tsize * 0.45);
      }
    }
    tex.needsUpdate = true;
  }

  paint(null); // immediate gradient + text
  if (project.image) {
    const im = new Image();
    im.onload = () => paint(im);
    im.src = project.image;
  }
  return tex;
}

/* ---------------- Panels ---------------- */
const PANEL_COUNT = projects.length; // 18
const CYL_RADIUS = 16; // carousel radius
const CYL_HEIGHT = 11; // vertical spread of the helix
const CYL_TURNS = 2; // how many times the panels wrap around
const CAM_BASE = CYL_RADIUS + 13; // resting camera distance
const panels = [];
const group = new THREE.Group();
scene.add(group);

const frameGeo = new THREE.BoxGeometry(1, 1, 0.18); // slab depth → visible edge

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(-2, -2);

for (let i = 0; i < PANEL_COUNT; i++) {
  const project = projects[i];
  const g = new THREE.Group();

  const portrait = project.orient === "port";
  const w = portrait ? 2.3 + Math.random() * 0.3 : 3.4 + Math.random() * 1.2;
  const h = portrait ? w * 1.55 : w * 0.56; // phone-shaped vs widescreen

  // reflective frame (own material so opacity can be tweaked per panel)
  // NOTE: this was a near-perfect white mirror (metal 1 / rough 0.25 / clearcoat 1 /
  // envMap 1.4) → it flashed the bright studio env map when the flat face aligned,
  // blinding the whole panel. Roughened + dimmed env reflection to spread that flash.
  const tint = new THREE.Color(catTints[project.cat] || 0x8fa3c8);
  const frameMat = new THREE.MeshPhysicalMaterial({
    color: 0x14141f, // lifted so the slab edge catches the nebula light
    emissive: tint,
    emissiveIntensity: 0.06, // whisper of category glow on the slab edges (rim does the real work)
    metalness: 1,
    roughness: 0.45,
    clearcoat: 1,
    clearcoatRoughness: 0.3,
    envMapIntensity: 1.0,
    transparent: true,
  });
  const frame = new THREE.Mesh(frameGeo, frameMat);
  frame.scale.set(w + 0.18, h + 0.18, 1);
  g.add(frame);

  // glossy screen
  const tex = makeScreenTexture(project);
  // Glossy but NOT mirror-like: a flat plane shares one normal, so a tight specular
  // lobe (low roughness / clearcoat / env reflection) flashes the ENTIRE panel white
  // at the alignment angle. Higher roughness spreads the point-light AND env-map lobes;
  // emissive base is kept (that's the deliberate readability/brightness floor).
  const screenMat = new THREE.MeshPhysicalMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.4,
    metalness: 0.15,
    roughness: 0.55,
    clearcoat: 0.1,
    clearcoatRoughness: 0.5,
    envMapIntensity: 0.45,
    transparent: true,
  });
  const screenGeo = new THREE.PlaneGeometry(w, h);
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.z = 0.1; // sits just outside the front bezel
  g.add(screen);

  // neon rim — a thin, crisp border ring flush on the frame's front face.
  // toneMapped:false keeps the category colour fully saturated (ACES otherwise
  // pastels it), and the hard geometry stays sharp in motion (no additive haze).
  const RIM_T = 0.085; // border thickness — wide enough to stay ≥1px even at glancing angles
  const ow = (w + 0.18) / 2 + RIM_T, oh = (h + 0.18) / 2 + RIM_T;
  const iw = (w + 0.18) / 2, ih = (h + 0.18) / 2;
  const rimShape = new THREE.Shape()
    .moveTo(-ow, -oh).lineTo(ow, -oh).lineTo(ow, oh).lineTo(-ow, oh).closePath();
  const rimHole = new THREE.Path()
    .moveTo(-iw, -ih).lineTo(iw, -ih).lineTo(iw, ih).lineTo(-iw, ih).closePath();
  rimShape.holes.push(rimHole);
  const rimMat = new THREE.MeshBasicMaterial({
    color: tint.clone().multiplyScalar(0.82), // a notch under full brightness → bloom hugs the line instead of haloing it
    toneMapped: false,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rim = new THREE.Mesh(new THREE.ShapeGeometry(rimShape), rimMat);
  rim.position.z = 0.096; // just proud of the frame's front face
  g.add(rim);

  // matching screen on the reverse side so the panel reads as a solid slab
  // from behind instead of vanishing to a thin line.
  const back = new THREE.Mesh(screenGeo, screenMat);
  back.position.z = -0.1;
  back.rotation.y = Math.PI;
  g.add(back);

  // Carousel placement: panels wrap around a vertical cylinder as a gentle
  // helix, each facing OUTWARD so whichever sits at the front faces the camera.
  const theta = (i / PANEL_COUNT) * Math.PI * 2 * CYL_TURNS;
  const py = (i / (PANEL_COUNT - 1) - 0.5) * CYL_HEIGHT;
  g.position.set(
    Math.sin(theta) * CYL_RADIUS,
    py,
    Math.cos(theta) * CYL_RADIUS
  );
  g.rotation.set(0, theta, 0); // face radially outward

  g.userData = {
    project,
    index: i,
    theta, // fixed slot angle around the cylinder
    baseY: py,
    baseRotY: theta,
    hover: 0,
    dim: 0, // 0 = full, 1 = dimmed by filter
    promote: 0, // 0 = normal, 1 = promoted (matches the active filter)
    phase: Math.random() * Math.PI * 2,
    speed: 0.3 + Math.random() * 0.4,
    amp: 0.12 + Math.random() * 0.22,
    screenMat,
    frameMat,
    rimMat,
  };

  group.add(g);
  panels.push(g);
}

/* Redraw panel titles once the brand font is ready → crisp text */
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    panels.forEach((g) => {
      const u = g.userData;
      const old = u.screenMat.map;
      const tex = makeScreenTexture(u.project);
      u.screenMat.map = tex;
      u.screenMat.emissiveMap = tex;
      u.screenMat.needsUpdate = true;
      if (old) old.dispose();
    });
  });
}

/* ---------------- Starfield ----------------
   Removed at the user's request: the drifting star points kept showing up between
   the panels (first as a "cube", then as a stray baby-blue dot). The scene now uses
   a clean deep-space backdrop — the fog + vignette + grain carry the depth instead. */

/* ---------------- Center piece: 3D planet + DIJA wordmark ---------------- */
let logoText = null; // billboarded wordmark (dots removed)
let planetGroup = null; // real 3D ball + wireframe shell
const LOGO_SIZE = 10.5;

// morphological opening on the alpha channel → wipes stray specks (the dots)
function openAlpha(data, W, H, r) {
  const n = W * H;
  const src = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) src[i] = data[i * 4 + 3];
  const ero = new Uint8ClampedArray(n);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let m = 255;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= H) continue;
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= W) continue;
          const a = src[yy * W + xx];
          if (a < m) m = a;
        }
      }
      ero[y * W + x] = m;
    }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let m = 0;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= H) continue;
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= W) continue;
          const a = ero[yy * W + xx];
          if (a > m) m = a;
        }
      }
      data[(y * W + x) * 4 + 3] = m;
    }
}

/* Shared fresnel-atmosphere factory (hero planet + the distant worlds).
   Every material made here is registered in atmosMats and gets uTime ticks. */
const atmosMats = [];
const distantWorlds = [];
let shootingStarTick = null;
function makeAtmosMat(power, tint, alpha) {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(tint) },
      uPow: { value: power },
      uAlpha: { value: alpha },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uPow; uniform float uAlpha; uniform float uTime;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPow);
        float breathe = 0.9 + 0.1 * sin(uTime * 0.6);
        gl_FragColor = vec4(uColor, f * uAlpha * breathe);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  atmosMats.push(m);
  return m;
}

// glowing 3D planet + geodesic wireframe shell (the logo motif, in true 3D)
(function buildPlanet() {
  const pc = document.createElement("canvas");
  pc.width = pc.height = 256;
  const q = pc.getContext("2d");
  const grd = q.createRadialGradient(96, 84, 8, 128, 128, 175);
  grd.addColorStop(0, "#d23ec8"); // deeper magenta core (no white blow-out)
  grd.addColorStop(0.5, "#8a1aa0");
  grd.addColorStop(0.82, "#2c0a50");
  grd.addColorStop(1, "#0a0322");
  q.fillStyle = grd;
  q.fillRect(0, 0, 256, 256);
  q.globalAlpha = 0.1; // faint bands for a gas-planet feel
  for (let i = 0; i < 7; i++) {
    q.fillStyle = i % 2 ? "#00f0ff" : "#ff2bd6";
    q.fillRect(0, 18 + i * 30, 256, 9);
  }
  q.globalAlpha = 1;
  const ballTex = new THREE.CanvasTexture(pc);
  ballTex.colorSpace = THREE.SRGBColorSpace;

  planetGroup = new THREE.Group();
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(2.9, 48, 48),
    new THREE.MeshStandardMaterial({
      map: ballTex,
      emissive: 0xff2bd6,
      emissiveMap: ballTex,
      emissiveIntensity: 0.38,
      roughness: 0.42,
      metalness: 0.25,
    })
  );
  planetGroup.add(ball);
  const wire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(4.3, 1),
    new THREE.MeshBasicMaterial({
      color: 0x3366ff, // blue triangles
      wireframe: true,
      transparent: true,
      opacity: 0.26, // dimmed ~25% — a hologram whisper, no lines fighting the wordmark
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  planetGroup.userData.wire = wire;
  planetGroup.add(wire);

  // fresnel atmosphere — the thin bright rim real planets have at their edge,
  // plus a soft outer halo (shared makeAtmosMat factory, breathes via uTime).
  const rimGlow = new THREE.Mesh(
    new THREE.SphereGeometry(2.96, 48, 48),
    makeAtmosMat(3.0, 0xff5bd6, 0.85)
  );
  const outerGlow = new THREE.Mesh(
    new THREE.SphereGeometry(3.6, 48, 48),
    makeAtmosMat(2.4, 0x8a4dff, 0.32)
  );
  outerGlow.material.side = THREE.BackSide;
  planetGroup.userData.atmos = [rimGlow.material, outerGlow.material];
  planetGroup.add(rimGlow, outerGlow);
  scene.add(planetGroup);
})();

/* ---------------- Deep-space set dressing ----------------
   Static stars (far, dim, NEVER moving — the old drifting field read as
   glitches), two small distant worlds in the composition's empty corners,
   and a rare shooting star. All fog:false so distance doesn't grey them. */
(function buildDeepSpace() {
  const mkStars = (count, size, opacity) => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 120 + Math.random() * 55;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) * 0.65; // flatten shell → fewer stars straight above
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xbfd0ff, size, sizeAttenuation: true,
        transparent: true, opacity, depthWrite: false, fog: false,
      })
    );
    pts.renderOrder = -6;
    scene.add(pts);
  };
  mkStars(340, 0.32, 0.55); // fine dust
  mkStars(70, 0.6, 0.8); // a handful of brighter ones

  const mkWorld = (radius, surface, rim, x, y, z) => {
    const g = new THREE.Group();
    g.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(radius, 32, 32),
        new THREE.MeshStandardMaterial({
          color: surface, emissive: surface, emissiveIntensity: 0.22,
          roughness: 0.65, metalness: 0.1, fog: false,
        })
      )
    );
    g.add(new THREE.Mesh(new THREE.SphereGeometry(radius * 1.03, 32, 32), makeAtmosMat(2.6, rim, 0.5)));
    g.position.set(x, y, z);
    g.userData.spin = 0.0006 + Math.random() * 0.0006;
    distantWorlds.push(g);
    scene.add(g);
  };
  mkWorld(1.15, 0x0f4d5c, 0x39c6ff, -40, 17, -58); // teal world, upper-left void
  mkWorld(0.7, 0x5c3a10, 0xffb300, 44, 21, -66); // amber world, upper-right void
  mkWorld(0.9, 0x2e1550, 0x8a4dff, -44, -15, -62); // violet world, lower-left void
  mkWorld(0.55, 0x531c30, 0xff4d6d, 45, -13, -60); // rose world, lower-right void

  // rare shooting star — a faint streak across the far background
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0xcfe4ff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const streak = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 0.055), streakMat);
  streak.renderOrder = -5;
  streak.visible = false;
  scene.add(streak);
  let flight = null;
  const launch = () => {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const ang = -(0.35 + Math.random() * 0.4);
    streak.position.set(dir * -(20 + Math.random() * 45), 22 + Math.random() * 14, -75 - Math.random() * 25);
    streak.rotation.z = ang * dir;
    flight = { vx: Math.cos(ang) * 60 * dir, vy: Math.sin(ang) * 60, life: 0 };
    streak.visible = true;
  };
  shootingStarTick = (dt) => {
    if (!flight) return;
    flight.life += dt;
    streak.position.x += flight.vx * dt;
    streak.position.y += flight.vy * dt;
    streakMat.opacity = Math.sin(Math.min(1, flight.life / 1.2) * Math.PI) * 0.65;
    if (flight.life >= 1.2) {
      flight = null;
      streak.visible = false;
      streakMat.opacity = 0;
    }
  };
  setInterval(() => {
    if (!document.hidden && !flight && Math.random() < 0.75) launch();
  }, 34000);
})();

// DIJA TECHNOLOGIES wordmark — loader-style gradient DIJA + white TECHNOLOGIES
(function buildWordmark() {
  const draw = () => {
    const W = 900;
    const H = 440;
    const S = 1.8; // supersample the wordmark canvas → crisp centre logo up close
    const cv = document.createElement("canvas");
    cv.width = W * S;
    cv.height = H * S;
    const cx = cv.getContext("2d");
    cx.scale(S, S); // draw in 900x440 space, rendered at S× resolution
    cx.textAlign = "center";
    cx.lineJoin = "round";

    const spaced = "letterSpacing" in cx;

    // --- DIJA: loader font (Orbitron 900) in the brand red — top-lit gradient like the corner logo ---
    cx.font = "900 200px Orbitron, 'Space Grotesk', sans-serif";
    if (spaced) cx.letterSpacing = "28px"; // ~0.14em like the loader
    cx.strokeStyle = "rgba(0,0,0,0.75)"; // thin outline for legibility against the planet
    cx.lineWidth = 10;
    cx.strokeText("DIJA", W / 2 + 14, 225);
    const g = cx.createLinearGradient(0, 80, 0, 225);
    g.addColorStop(0, "#ff7a5c");
    g.addColorStop(0.5, "#ff1e1e");
    g.addColorStop(1, "#c20014");
    cx.fillStyle = g;
    cx.fillText("DIJA", W / 2 + 14, 225);

    // --- TECHNOLOGIES: white, letter-spaced (12 chars → smaller than old STUDIOS) ---
    cx.font = "700 44px Orbitron, 'Space Grotesk', sans-serif";
    if (spaced) cx.letterSpacing = "14px";
    cx.lineWidth = 7;
    cx.strokeStyle = "rgba(0,0,0,0.9)";
    cx.strokeText("TECHNOLOGIES", W / 2 + 7, 330);
    cx.fillStyle = "#ffffff";
    cx.fillText("TECHNOLOGIES", W / 2 + 7, 330);
    if (spaced) cx.letterSpacing = "0px";

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    logoText = new THREE.Mesh(
      new THREE.PlaneGeometry(LOGO_SIZE, (LOGO_SIZE * H) / W),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      })
    );
    logoText.renderOrder = 3;
    scene.add(logoText);
  };
  // wait for Orbitron so the wordmark isn't drawn in a fallback font
  if (document.fonts && document.fonts.load) {
    Promise.all([
      document.fonts.load("900 200px Orbitron"),
      document.fonts.load("700 44px Orbitron"),
    ])
      .then(draw)
      .catch(draw);
  } else {
    draw();
  }
})();

/* ---------------- Post-processing (DoF + bloom) ---------------- */
// Tunable depth-of-field: larger aperture / maxblur = stronger blur.
// Halved after the neon rims went in: bokeh on a thin bright line reads as a
// "wavy double frame" on off-focus panels, not as depth. (Was 0.00007 / 0.004.)
const DOF_APERTURE = 0.000032;
const DOF_MAXBLUR = 0.0018;

// The composer renders into an offscreen target, which silently DROPS the
// canvas's built-in antialiasing — thin bright edges (the neon rims) came out
// stair-stepped and shimmered in motion. A multisampled (MSAA) target restores
// true edge smoothing through the whole post-processing pipeline.
const _bufSize = renderer.getDrawingBufferSize(new THREE.Vector2());
const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(_bufSize.x, _bufSize.y, {
    samples: 8, // max MSAA — thin glancing-angle rims need every sample
    type: THREE.HalfFloatType,
  })
);
composer.addPass(new RenderPass(scene, camera));

const bokeh = new BokehPass(scene, camera, {
  focus: 13.0, // world distance kept sharp (updated each frame)
  aperture: DOF_APERTURE,
  maxblur: DOF_MAXBLUR,
  width: window.innerWidth,
  height: window.innerHeight,
});
composer.addPass(bokeh);
// depth-of-field OFF — on the crisp neon rims its off-focus blur read as wavy/soft
// edges on every panel not at the exact focus plane. The nebula atmosphere now
// carries the depth, so every panel stays razor-sharp. (Flip true to bring it back.)
bokeh.enabled = false;

const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.42, // strength
  0.8, // radius
  0.93 // threshold — only the brightest pixels bloom (no panel wash-out)
);
composer.addPass(bloom);

// colour grade — one cinematic pass over the final frame: mild filmic S-curve,
// a saturation lift, and violet-tinted shadows so panels/nebula/planet share
// one "graded" look instead of reading as separate elements.
const gradePass = new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      vec3 s = col * col * (3.0 - 2.0 * col);   // smoothstep S-curve
      col = mix(col, s, 0.35);                   // mild filmic contrast
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, 1.14);             // saturation lift
      col += (1.0 - smoothstep(0.0, 0.4, l)) * vec3(0.016, 0.006, 0.042); // violet shadow floor
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(gradePass);

/* ---------------- Interaction state ---------------- */
const targetCam = new THREE.Vector2(0, 0);
let spin = 0; // cylinder rotation angle
let spinVel = 0; // inertia carried after a drag
let camDist = 60; // starts far → flies in
let targetDist = 60;
let dragging = false;
let dragX = 0;
let downX = 0;
let downY = 0;
let moved = 0;
// A finger is less precise than a mouse, so it gets a bigger slop radius before a
// press counts as a drag rather than a tap.
const DRAG_SLOP = matchMedia("(pointer: coarse)").matches ? 16 : 6;
let pointerIsDown = false; // a press that STARTED on the canvas is still held
let tapCandidate = false; // that press ended without ever becoming a drag
let tapX = 0;
let tapY = 0;
let activeCat = null;
let currentIndex = 0; // the focused panel
let snapTarget = null; // when set, spin eases here (focus); null = free / inertia
let focusY = 0; // camera height target: 0 = planet-centred browse, baseY = focused panel
let camLookCur = 0; // smoothed lookAt height

const cursorEl = document.getElementById("cursor");
const hoverLabel = document.getElementById("hoverLabel");

window.addEventListener("pointermove", (e) => {
  const nx = (e.clientX / window.innerWidth) * 2 - 1;
  const ny = (e.clientY / window.innerHeight) * 2 - 1;
  pointer.set(nx, -ny);
  targetCam.set(nx, ny);
  if (cursorEl) {
    cursorEl.style.left = e.clientX + "px";
    cursorEl.style.top = e.clientY + "px";
  }
  if (hoverLabel.classList.contains("show")) {
    hoverLabel.style.left = e.clientX + "px";
    hoverLabel.style.top = e.clientY + "px";
  }
  if (pointerIsDown) {
    // FARTHEST the finger/mouse strayed from where it went down — NOT a running
    // sum. Summing was a bug that made panels unopenable on phones: a touch screen
    // fires a stream of pointermove events during even a still tap, and each one
    // re-added the full offset from the down-point, so a 3px-jittery tap racked up
    // 30+ "movement" and was judged a drag. A mouse sits still and fires none,
    // which is why desktop never showed it.
    moved = Math.max(
      moved,
      Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY)
    );
    // A drag begins HERE, once the finger has actually travelled — not on touch-
    // down. Before this, any thumb wobble immediately spun the cylinder and
    // dropped the camera out of focus, so even a tap that DID open a panel first
    // shoved the scene around. Below the slop, a resting finger changes nothing.
    if (!dragging && moved > DRAG_SLOP) {
      dragging = true;
      snapTarget = null; // free-spin while the user drags
      focusY = 0; // browse at planet-centre height (focus only on explicit nav)
      dragX = e.clientX; // measure from here, or the spin jumps by DRAG_SLOP px
    }
    if (dragging) {
      const dx = e.clientX - dragX;
      spin += dx * 0.006; // drag to spin the carousel
      spinVel = dx * 0.006; // remember velocity for release inertia
    }
  }
  dragX = e.clientX;
});

canvas.addEventListener("pointerdown", (e) => {
  pointerIsDown = true;
  dragging = false; // a resting finger is not yet a drag
  tapCandidate = false;
  hideScrollCue();
  dragX = downX = e.clientX;
  downY = e.clientY;
  moved = 0;
});

window.addEventListener("pointerup", (e) => {
  // A press that started on the canvas and never turned into a drag is a TAP.
  tapCandidate = pointerIsDown && !dragging;
  tapX = e.clientX;
  tapY = e.clientY;
  pointerIsDown = false;
  dragging = false; // inertia (if any) now coasts in animate()
  // (carousel spin makes no sound — the flick "whoosh" was removed per request)
});

// The browser can steal a touch mid-gesture (system back-swipe, multi-touch).
window.addEventListener("pointercancel", () => {
  pointerIsDown = false;
  dragging = false;
  tapCandidate = false;
});

/* THE PANEL OPENS ON `click`, NOT ON `pointerup`. This is load-bearing, do not
   "simplify" it back.
   A tap fires pointerdown → pointerup → click. When the overlay was opened during
   pointerup, the overlay's backdrop was already on screen — under the finger — by
   the time the tap's own click was dispatched, so the click landed on the backdrop
   and CLOSED the panel again about 8ms after opening it. On a phone that read as
   "it makes a sound and moves but nothing opens" (the open chime and the close
   chime, back to back), and it appeared to work only when the finger happened to
   land over the overlay's content instead of its backdrop.
   Opening on click instead means the click has already been dispatched to the
   canvas before the overlay exists, so there is nothing for it to fall through to. */
canvas.addEventListener("click", () => {
  if (!tapCandidate) return; // it was a drag, not a tap
  tapCandidate = false;
  // Raycast from where the finger LIFTED. On touch there is no hover, so the
  // stored pointer can be stale; the release coords are always the real spot.
  pointer.set(
    (tapX / window.innerWidth) * 2 - 1,
    -((tapY / window.innerHeight) * 2 - 1)
  );
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(group.children, true);
  if (hits.length) openProject(hits[0].object.parent.userData);
});
window.addEventListener(
  "wheel",
  (e) => {
    if (gridViewEl.classList.contains("open")) return; // grid scrolls, camera stays
    targetDist = THREE.MathUtils.clamp(
      targetDist + e.deltaY * 0.02,
      CYL_RADIUS + 6,
      CYL_RADIUS + 34
    );
  },
  { passive: true }
);

/* ---------------- Carousel navigation (snap-to-focus) ---------------- */
const TWO_PI = Math.PI * 2;

// spin value (nearest to current) that brings panel i to dead-front
function spinForIndex(i) {
  let target = -panels[i].userData.theta;
  target += Math.round((spin - target) / TWO_PI) * TWO_PI;
  return target;
}
// index of the panel currently closest to the front
function frontIndex() {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < PANEL_COUNT; i++) {
    let a = (panels[i].userData.theta + spin) % TWO_PI;
    a = Math.atan2(Math.sin(a), Math.cos(a)); // wrap to -π..π
    if (Math.abs(a) < bd) {
      bd = Math.abs(a);
      best = i;
    }
  }
  return best;
}
// fly the carousel so panel i is centred + focused
function focusIndex(i) {
  currentIndex = ((i % PANEL_COUNT) + PANEL_COUNT) % PANEL_COUNT;
  snapTarget = spinForIndex(currentIndex);
  focusY = panels[currentIndex].userData.baseY; // rise/fall to centre this panel
  spinVel = 0;
  blip(660, 0.12, 0.06); // soft tick (silent if muted)
  hideScrollCue();
}
function step(dir) {
  focusIndex(currentIndex + dir);
}

// clickable progress dots (one per panel)
const progressEl = document.getElementById("progress");
const dots = [];
for (let i = 0; i < PANEL_COUNT; i++) {
  const d = document.createElement("button");
  d.className = "pdot";
  d.setAttribute("aria-label", "Go to panel " + (i + 1));
  d.addEventListener("click", () => focusIndex(i));
  progressEl.appendChild(d);
  dots.push(d);
}
let lastDot = -1;
function updateDots(idx) {
  if (idx === lastDot) return;
  if (dots[lastDot]) dots[lastDot].classList.remove("on");
  if (dots[idx]) dots[idx].classList.add("on");
  lastDot = idx;
}

document.getElementById("prevBtn").addEventListener("click", () => step(-1));
document.getElementById("nextBtn").addEventListener("click", () => step(1));

// arrow-key nav — but NOT while typing or with the detail overlay open
window.addEventListener("keydown", (e) => {
  const tag = document.activeElement && document.activeElement.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  if (projectEl.classList.contains("open")) return;
  if (gridViewEl.classList.contains("open")) return;
  if (e.key === "ArrowLeft") step(-1);
  else if (e.key === "ArrowRight") step(1);
});

// the animated drag cue fades away after the first real interaction
const scrollCueEl = document.getElementById("scrollCue");
let cueHidden = false;
function hideScrollCue() {
  if (cueHidden || !scrollCueEl) return;
  cueHidden = true;
  scrollCueEl.classList.add("gone");
}

// mobile hamburger → slide-in menu sheet
const menuToggleBtn = document.getElementById("menuToggle");
const menuEl = document.getElementById("menu");
function setMenuOpen(open) {
  menuEl.classList.toggle("open", open);
  menuToggleBtn.classList.toggle("open", open);
  menuToggleBtn.setAttribute("aria-expanded", String(open));
}
if (menuToggleBtn && menuEl) {
  menuToggleBtn.addEventListener("click", () =>
    setMenuOpen(!menuEl.classList.contains("open"))
  );
  menuEl.querySelectorAll(".menu-item").forEach((b) =>
    b.addEventListener("click", () => setMenuOpen(false))
  );
}

/* ---------------- Category filter ---------------- */
function setFilter(cat) {
  activeCat = activeCat === cat ? null : cat;
  panels.forEach((g) => {
    const match = !activeCat || g.userData.project.cat === activeCat;
    g.userData.dimTarget = activeCat && !match ? 1 : 0;
    g.userData.promoteTarget = activeCat && match ? 1 : 0; // reflow: matches pop forward
  });
  document.querySelectorAll(".menu-item").forEach((b) => {
    b.classList.toggle("active", b.dataset.cat === activeCat);
  });
  if (activeCat) {
    violet.color.copy(new THREE.Color(catTints[activeCat]));
    violet.intensity = 22;
    // fly to the first panel of this category
    const idx = panels.findIndex((g) => g.userData.project.cat === activeCat);
    if (idx >= 0) focusIndex(idx);
  } else {
    violet.color.set(0x3a66ff);
    violet.intensity = 12;
  }
}

document.querySelectorAll(".menu-item").forEach((btn) => {
  btn.addEventListener("mouseenter", () => {
    if (activeCat) return;
    violet.color.set(catTints[btn.dataset.cat] || 0x3a66ff);
    violet.intensity = 22;
  });
  btn.addEventListener("mouseleave", () => {
    if (activeCat) return;
    violet.color.set(0x3a66ff);
    violet.intensity = 12;
  });
  btn.addEventListener("click", () => {
    if (btn.dataset.cat === "contact") openContact();
    else setFilter(btn.dataset.cat);
  });
});

/* ---------------- Nav ---------------- */
document.querySelectorAll(".nav-link").forEach((a) => {
  a.addEventListener("click", (e) => {
    if (a.getAttribute("href") !== "#") return; // real links (e.g. /check/) navigate normally
    e.preventDefault();
    document
      .querySelectorAll(".nav-link")
      .forEach((n) => n.classList.remove("is-active"));
    a.classList.add("is-active");
    if (a.dataset.view === "contact") openContact();
  });
});

const ctaBtn = document.getElementById("ctaProject");
if (ctaBtn)
  ctaBtn.addEventListener("click", (e) => {
    e.preventDefault();
    openContact();
  });

/* ---------------- Grid / index view ---------------- */
const gridViewEl = document.getElementById("gridView");
const gridCardsEl = document.getElementById("gridCards");
projects.forEach((p, i) => {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "grid-card";
  const tint = (catColors[p.cat] || [])[1] || "#8fa3c8";
  card.innerHTML = `
    <span class="gc-img${p.image ? "" : " gc-noimg"}"${p.image ? ` style="background-image:url('${p.image}')"` : ""}>${p.image ? "" : p.title}</span>
    <span class="gc-meta">
      <span class="gc-cat" style="color:${tint}">${catLabels[p.cat] || ""}</span>
      <span class="gc-title">${p.title}</span>
      ${p.tagline ? `<span class="gc-tag">${p.tagline}</span>` : ""}
    </span>`;
  card.addEventListener("click", () => {
    closeGrid();
    focusIndex(i);
    setTimeout(() => openProject({ project: p, index: i }), 650);
  });
  gridCardsEl.appendChild(card);
});
function openGrid() {
  gridViewEl.classList.add("open");
  gridViewEl.setAttribute("aria-hidden", "false");
  hideScrollCue();
}
function closeGrid() {
  gridViewEl.classList.remove("open");
  gridViewEl.setAttribute("aria-hidden", "true");
}
document.getElementById("gridToggle").addEventListener("click", (e) => {
  e.preventDefault();
  gridViewEl.classList.contains("open") ? closeGrid() : openGrid();
});
document.getElementById("gridClose").addEventListener("click", closeGrid);
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeGrid();
});

/* ---------------- Project overlay ---------------- */
const projectEl = document.getElementById("project");
function openProject(data) {
  const { project } = data;
  projectEl.querySelector(".project-cat").textContent = catLabels[project.cat] || "";
  projectEl.querySelector(".project-title").textContent = project.title;
  projectEl.querySelector(".project-desc").textContent = project.desc || "";

  projectEl.querySelector(".project-tags").innerHTML = (project.tags || [])
    .map((t) => `<span>${t}</span>`)
    .join("");
  projectEl.querySelector(".project-features").innerHTML = (project.features || [])
    .map((f) => `<li>${f}</li>`)
    .join("");

  const actEl = projectEl.querySelector(".project-actions");
  if (project.contact) {
    actEl.innerHTML = `
      <form class="cform">
        <input name="name" placeholder="YOUR NAME" required />
        <input name="email" type="email" placeholder="YOUR EMAIL" required />
        <textarea name="message" rows="3" placeholder="TELL US ABOUT YOUR IDEA…" required></textarea>
        <button type="submit" class="project-cta">SEND MESSAGE <span>&rarr;</span></button>
        <div class="cform-status" aria-live="polite"></div>
      </form>
      <a class="email-link" href="mailto:dija-technologies@dija-technologies.com">dija-technologies@dija-technologies.com</a>
      <div class="contact-links">
        <a href="https://wa.me/201152117994?text=Hi%20DIJA%20%E2%80%94%20I%20found%20you%20through%20your%20website."
           target="_blank" rel="noopener"
           onclick="if(window.umami)umami.track('whatsapp-click',{from:'contact'})">WHATSAPP</a>
        <span>·</span>
        <a href="https://www.linkedin.com/in/amir-mohamed-34021622" target="_blank" rel="noopener"
           onclick="if(window.umami)umami.track('linkedin-click',{from:'contact'})">LINKEDIN</a>
      </div>`;
    wireContactForm(actEl.querySelector(".cform"));
  } else if (project.cta) {
    // Same-site links (case study, contact) navigate in place; external links
    // (game demos etc.) open in a new tab.
    const external = /^https?:\/\//.test(project.cta.href);
    const tgt = external ? ` target="_blank" rel="noreferrer"` : "";
    actEl.innerHTML = `<a class="project-cta" href="${project.cta.href}"${tgt}>${project.cta.label} <span>&rarr;</span></a>`;
  } else {
    actEl.innerHTML = "";
  }

  projectEl.classList.add("open");
  chimeOpen();
}
function openContact() {
  const p = projects.find((x) => x.contact);
  if (p) openProject({ project: p, index: projects.indexOf(p) });
}
// Contact form — delivery chain: our own VPS relay (Telegram + email) first,
// then formsubmit.co, then a pre-filled mailto handoff so no lead is lost.
function wireContactForm(form) {
  if (!form) return;
  const send = async (url, body) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error();
  };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = form.querySelector(".cform-status");
    const payload = Object.fromEntries(new FormData(form).entries());
    status.textContent = "TRANSMITTING…";
    const done = () => {
      form.reset();
      status.textContent = "✓ MESSAGE TRANSMITTED — we answer fast.";
    };
    // two channels in parallel: own VPS relay (Telegram + log) and
    // Web3Forms (email → official inbox; their free plan is browser-only,
    // so this call must come from the visitor's browser, not the server)
    const results = await Promise.allSettled([
      send("/api/contact", payload),
      send("https://api.web3forms.com/submit", {
        access_key: "801ff1a0-a209-4a42-be6d-4a2b06276736",
        subject: "New message — DIJA TECHNOLOGIES",
        from_name: "DIJA site contact form",
        ...payload,
      }),
    ]);
    if (results.some((r) => r.status === "fulfilled")) return done();
    try {
      await send("https://formsubmit.co/ajax/amirf.13@gmail.com", {
        ...payload,
        _subject: "New message — DIJA TECHNOLOGIES",
        _template: "table",
        _captcha: "false",
      });
      return done();
    } catch {}
    const subject = encodeURIComponent("Project inquiry — DIJA TECHNOLOGIES");
    const body = encodeURIComponent(
      `${payload.message || ""}\n\n— ${payload.name || ""} (${payload.email || ""})`
    );
    status.innerHTML =
      `The relay is busy — ` +
      `<a href="mailto:dija-technologies@dija-technologies.com?subject=${subject}&body=${body}">` +
      `tap here to send it by email instead</a> — your message is already filled in.`;
  });
}
function closeProject() {
  if (projectEl.classList.contains("open")) chimeClose();
  projectEl.classList.remove("open");
}
projectEl.querySelector(".project-close").addEventListener("click", closeProject);
projectEl.querySelector(".project-backdrop").addEventListener("click", closeProject);
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeProject();
});

/* ---------------- Ask bar — a real conversation, not canned replies ----------
   Was five hard-coded sentences + keyword matching. Now it talks to /api/chat,
   which runs the assistant on our own VPS. Multi-turn: chatId threads the
   conversation so the visitor can follow up instead of starting over. */
const askForm = document.querySelector(".ask");
const askInput = document.querySelector(".ask-input");
const askAnswer = document.querySelector(".ask-answer");
let chatId = sessionStorage.getItem("dija.chat") || "";
let chatBusy = false;

function escapeText(s) {
  const d = document.createElement("div");
  d.textContent = s == null ? "" : s;
  return d.innerHTML;
}

function chatSay(who, text, cls) {
  const line = document.createElement("div");
  line.className = "ask-line" + (cls ? " " + cls : "");
  line.innerHTML =
    `<span class="ask-who">${who}</span><span class="ask-text">${escapeText(text)}</span>`;
  askAnswer.appendChild(line);
  askAnswer.classList.add("show");
  askAnswer.scrollTop = askAnswer.scrollHeight;
  return line;
}

askForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = askInput.value.trim();
  if (!q || chatBusy) return;
  askInput.value = "";
  chatBusy = true;
  askInput.disabled = true;

  chatSay("YOU", q, "me");
  const thinking = chatSay("DIJA", "…", "wait");

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: q, chat_id: chatId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "The assistant is unavailable.");
    if (data.chat_id) {
      chatId = data.chat_id;
      sessionStorage.setItem("dija.chat", chatId);
    }
    thinking.remove();
    chatSay("DIJA", data.reply);
    if (window.umami) umami.track("chat-message");
  } catch (err) {
    thinking.remove();
    chatSay("DIJA", err.message || "Something went wrong — try again.", "err");
  } finally {
    chatBusy = false;
    askInput.disabled = false;
    askInput.focus();
  }
});

/* ---------------- Chat launcher (phones) -------------------------------------
   The ask bar is always open on desktop. On a phone it hides behind this button
   and slides up as a bottom sheet, because a 360px bar has nowhere to live on a
   375px screen — the previous behaviour was to hide the chat entirely below
   720px, which locked phone visitors out of the one thing that captures leads. */
const chatFab = document.getElementById("chatFab");
let chatGreeted = false;

function setChatOpen(open) {
  document.body.classList.toggle("chat-open", open);
  chatFab.classList.toggle("open", open);
  chatFab.setAttribute("aria-expanded", String(open));
  chatFab.setAttribute("aria-label", open ? "Close chat" : "Chat with DIJA");
  if (!open) return;

  // An empty sheet asks the visitor to think of a question cold. One line telling
  // them what this thing can answer is the difference between a chat and a lead.
  if (!chatGreeted) {
    chatGreeted = true;
    chatSay(
      "DIJA",
      "Hi 👋 Ask me anything — games, apps, or software for your business. What are you building?"
    );
  }
  askAnswer.classList.add("show");
  askInput.focus();
}

chatFab.addEventListener("click", () => {
  const opening = !document.body.classList.contains("chat-open");
  setChatOpen(opening);
  if (opening && window.umami) umami.track("chat-open-mobile");
});

// Esc closes the sheet — but only if the project overlay isn't the thing on top.
window.addEventListener("keydown", (e) => {
  if (
    e.key === "Escape" &&
    document.body.classList.contains("chat-open") &&
    !projectEl.classList.contains("open")
  ) {
    setChatOpen(false);
  }
});

/* ---------------- Cursor hot-state over interactive things ---------------- */
document
  .querySelectorAll("a, button, input, .menu-item")
  .forEach((el) => {
    el.addEventListener("mouseenter", () => cursorEl.classList.add("hot"));
    el.addEventListener("mouseleave", () => cursorEl.classList.remove("hot"));
  });

/* ---------------- Audio (procedural SFX + a real lounge track) ---------------- */
let audioCtx = null;
let masterGain = null;
let audioReady = false;
let muted = false;
let musicEl = null;
// Background music — smooth bossa lounge (Kevin MacLeod, CC BY). Swap MUSIC_SRC
// to "audio/sidewalk-shade.mp3" (also bossa) or the older airport/backbay tracks.
const MUSIC_SRC = "audio/bossa-antigua.mp3";
const MUSIC_VOL = 0.5; // 0–1

function initAudio() {
  if (audioReady) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioReady = true;
  audioCtx = new AC();

  // master chain WITH a limiter so overlapping SFX never clip / distort
  masterGain = audioCtx.createGain();
  masterGain.gain.value = muted ? 0 : 0.6;
  const limiter = audioCtx.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.knee.value = 8;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;
  masterGain.connect(limiter);
  limiter.connect(audioCtx.destination);

  // looping background track, played via its own <audio> element
  startMusic();
}

/* looping background music (real lounge track, gently faded in) */
function startMusic() {
  if (musicEl) {
    musicEl.play().catch(() => {});
    return;
  }
  musicEl = new Audio(MUSIC_SRC);
  musicEl.loop = true;
  musicEl.preload = "auto";
  musicEl.volume = 0;
  musicEl.muted = muted;
  musicEl.play().then(fadeMusicIn).catch(() => {});
}
function fadeMusicIn() {
  if (!musicEl) return;
  musicEl.volume = Math.min(MUSIC_VOL, musicEl.volume + 0.03);
  if (musicEl.volume < MUSIC_VOL - 0.001) setTimeout(fadeMusicIn, 90);
}

// soft sine "note" with a gentle attack/release — no clicks, no distortion
function blip(freq, dur = 0.18, vol = 0.1) {
  if (!audioCtx || muted) return;
  const now = audioCtx.currentTime;
  const o = audioCtx.createOscillator();
  const f = audioCtx.createBiquadFilter();
  const g = audioCtx.createGain();
  f.type = "lowpass";
  f.frequency.value = 2600;
  o.type = "sine";
  o.frequency.setValueAtTime(freq, now);
  o.connect(f);
  f.connect(g);
  g.connect(masterGain);
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(vol, now + 0.02); // soft attack
  g.gain.exponentialRampToValueAtTime(0.0006, now + dur); // smooth tail
  o.start(now);
  o.stop(now + dur + 0.05);
}

function chimeOpen() {
  blip(523.25, 0.5, 0.11);
  setTimeout(() => blip(783.99, 0.6, 0.09), 90);
}
function chimeClose() {
  blip(392.0, 0.45, 0.09);
  setTimeout(() => blip(261.63, 0.5, 0.07), 80);
}

// Audio unlocks via the ENTER gate (see enterSite) — a guaranteed user gesture.
// No global first-gesture listener, which also avoids the "explore muted" race
// (pointerdown firing before the button click and starting music unmuted).

// mute toggle
const soundBtn = document.getElementById("sound");
function setMuted(m) {
  muted = m;
  if (masterGain && audioCtx) {
    masterGain.gain.linearRampToValueAtTime(
      muted ? 0 : 0.6,
      audioCtx.currentTime + 0.2
    );
  }
  if (musicEl) musicEl.muted = muted; // the <audio> track sits outside masterGain
  soundBtn.classList.toggle("muted", muted);
  soundBtn.setAttribute("aria-label", muted ? "Unmute" : "Mute");
}
soundBtn.addEventListener("click", () => {
  initAudio();
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  startMusic();
  setMuted(!muted);
});

/* ---------------- Resize ---------------- */
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

/* ---------------- Loader → Enter gate → intro ---------------- */
const loaderEl = document.getElementById("loader");
const barEl = document.querySelector(".loader-bar span");
const pctEl = document.querySelector(".loader-pct");
const uiEl = document.getElementById("ui");
document.getElementById("total").textContent = String(PANEL_COUNT).padStart(2, "0");
let entered = false;
let progress = 0;
const fakeLoad = setInterval(() => {
  progress = Math.min(100, progress + Math.random() * 18);
  barEl.style.width = progress + "%";
  pctEl.textContent = Math.floor(progress) + "%";
  if (progress >= 100) {
    clearInterval(fakeLoad);
    setTimeout(() => loaderEl.classList.add("loaded"), 300); // reveal the ENTER buttons
  }
}, 180);

// The ENTER buttons are the audio-unlock gesture AND kick off the fly-in.
function enterSite(withSound) {
  if (entered) return;
  entered = true;
  muted = !withSound; // set BEFORE initAudio → startMusic (honours `muted`; no race)
  initAudio();
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  soundBtn.classList.toggle("muted", muted);
  soundBtn.setAttribute("aria-label", muted ? "Unmute" : "Mute");
  loaderEl.classList.add("hidden");
  uiEl.classList.add("ready");
  targetDist = CAM_BASE; // cinematic fly-in
  // land focused (and vertically centred) on CUBE CRASH; keep the drag cue showing
  currentIndex = 0;
  snapTarget = spinForIndex(0);
  focusY = 0; // keep the planet-centred hero on entry
  // deep link from /check/ and elsewhere: /#contact opens the contact form
  if (window.location.hash === "#contact") setTimeout(openContact, 900);
}
document.getElementById("enterSound").addEventListener("click", () => enterSite(true));
document.getElementById("enterMuted").addEventListener("click", () => enterSite(false));

/* ---------------- Pause when tab hidden ----------------
   Single persistent loop; the browser throttles rAF while the tab is
   hidden, so the GPU idles without us stopping (and restarting) the loop. */
let visible = !document.hidden;
document.addEventListener("visibilitychange", () => {
  visible = !document.hidden;
});

/* ---------------- Animation loop ---------------- */
const clock = new THREE.Clock();
const countEl = document.getElementById("count");

function animate() {
  requestAnimationFrame(animate);
  if (!visible) return;
  const t = clock.getElapsedTime();
  const dt = Math.min(0.05, t - (animate._pt || t));
  animate._pt = t;
  if (shootingStarTick) shootingStarTick(dt);

  // aurora drift — nebula clouds breathe and wander, too slow to notice consciously
  nebulaSprites.forEach((sp) => {
    const u = sp.userData;
    sp.position.x = u.baseX + Math.sin(t * 0.03 + u.phase) * 4;
    sp.position.y = u.baseY + Math.cos(t * 0.022 + u.phase) * 3;
    sp.material.opacity = u.baseOp * (1 + 0.22 * Math.sin(t * 0.045 + u.phase * 2));
  });

  // hover detection
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(group.children, true);
  const hovered = hits.length ? hits[0].object.parent : null;

  // hover label + soft tick when a new panel is highlighted
  if (hovered && !projectEl.classList.contains("open")) {
    hoverLabel.textContent = hovered.userData.project.title;
    hoverLabel.classList.add("show");
  } else {
    hoverLabel.classList.remove("show");
  }

  panels.forEach((g) => {
    const u = g.userData;

    // gentle bob + micro-sway (orientation stays radial / outward-facing)
    g.position.y = u.baseY + Math.sin(t * u.speed + u.phase) * u.amp;
    g.rotation.y = u.baseRotY + Math.sin(t * u.speed + u.phase) * 0.03;
    g.rotation.x = Math.sin(t * u.speed * 0.8 + u.phase) * 0.02;
    g.rotation.z = Math.sin(t * 0.3 + u.phase) * 0.015;

    // hover response
    const want = g === hovered ? 1 : 0;
    u.hover += (want - u.hover) * 0.12;

    // filter dim + "reflow" promote (matching panels pop, others fade)
    u.dim += ((u.dimTarget || 0) - u.dim) * 0.1;
    u.promote += ((u.promoteTarget || 0) - u.promote) * 0.08;

    // front panels glow a touch brighter than those swinging around the back
    const facing = Math.cos(u.theta + spin); // 1 = front · -1 = back

    const s = 1 + u.hover * 0.12 + u.promote * 0.16;
    g.scale.setScalar(s);
    u.screenMat.emissiveIntensity =
      0.46 + u.hover * 0.45 + u.promote * 0.3 - u.dim * 0.15 + Math.max(0, facing) * 0.08;
    u.screenMat.opacity = 1 - u.dim * 0.4; // gentler filter dim → stays bright
    u.frameMat.opacity = 1 - u.dim * 0.4;
    // rim: solid at rest, brightens on hover / filter-match / front-facing, fades when dimmed
    u.rimMat.opacity = Math.min(
      1,
      (0.5 + u.hover * 0.4 + u.promote * 0.15 + Math.max(0, facing) * 0.12) * (1 - u.dim * 0.8)
    );
  });

  // cylinder spin: snap-to-focus / drag inertia / settle onto the nearest panel
  if (dragging) {
    // spin is updated live in the pointermove handler
  } else if (snapTarget !== null) {
    spin += (snapTarget - spin) * 0.09;
    if (Math.abs(snapTarget - spin) < 0.0008) spin = snapTarget;
  } else {
    spin += spinVel;
    spinVel *= 0.94;
    if (Math.abs(spinVel) < 0.0016) {
      currentIndex = frontIndex(); // coast settled → snap onto the nearest panel
      snapTarget = spinForIndex(currentIndex);
    }
  }
  group.rotation.y = spin;

  // while dragging, keep the focus index + dots tracking the front panel
  if (dragging) {
    const fi = frontIndex();
    if (fi !== currentIndex) currentIndex = fi; // keep dots/count tracking the front
  }
  updateDots(currentIndex);

  // camera dolly (fly-in / zoom) + vertical focus + subtle look-around parallax
  camDist += (targetDist - camDist) * 0.04;
  if (bokeh.uniforms && bokeh.uniforms.focus)
    bokeh.uniforms.focus.value = Math.max(4, camDist - CYL_RADIUS);
  camera.position.x += (targetCam.x * 5 - camera.position.x) * 0.05;
  camera.position.y += (focusY - targetCam.y * 3 - camera.position.y) * 0.05;
  camera.position.z = camDist;
  camLookCur += (focusY - camLookCur) * 0.05; // look level with the focused panel
  camera.lookAt(0, camLookCur, 0);

  // center piece: planet spins, wordmark billboards just in front of it
  const dir = camera.position.clone().normalize();
  if (planetGroup) {
    planetGroup.rotation.y += 0.0025;
    if (planetGroup.userData.wire) planetGroup.userData.wire.rotation.y -= 0.005;
    atmosMats.forEach((m) => (m.uniforms.uTime.value = t));
    distantWorlds.forEach((w) => (w.rotation.y += w.userData.spin));
  }
  if (logoText) {
    logoText.position.copy(dir).multiplyScalar(4.6);
    logoText.quaternion.copy(camera.quaternion);
    logoText.material.opacity = 0.92 + Math.sin(t * 0.8) * 0.08;
  }

  if (countEl)
    countEl.textContent = String(currentIndex + 1).padStart(2, "0");

  composer.render();
}
animate();
