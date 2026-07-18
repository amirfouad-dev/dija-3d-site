import puppeteer from "puppeteer-core";
const URL = process.argv[2] || "http://localhost:5500";
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: "new",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  protocolTimeout: 600000,
});
const page = await browser.newPage();
await page.emulate({
  name: "phone",
  viewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  userAgent: "Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36",
});
const errors = [];
page.on("pageerror", e => errors.push(String(e)));
await page.goto(URL, { waitUntil: "networkidle2" });
await page.evaluate(() => document.getElementById("enterMuted").click());
await new Promise(r => setTimeout(r, 5000));

// Find a panel, then PARK the pointer there and let the camera parallax settle.
// (The probe itself sways the camera; tapping mid-sway was making my own test miss.)
const hit = await page.evaluate(async () => {
  const canvas = document.querySelector("canvas");
  const hover = document.getElementById("hoverLabel");
  const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const move = (x, y) => canvas.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y, bubbles: true, pointerId: 1, pointerType: "touch", isPrimary: true }));

  // Collect EVERY point that lands on one particular panel, then aim at its centroid.
  // Taking the first hit gave me a panel EDGE, and the panels bob gently, so the edge
  // slid out from under the finger — my own test was missing, not the site.
  const pts = {};
  for (let y = 280; y <= 640; y += 24)
    for (let x = 50; x <= 340; x += 24) {
      move(x, y); await frame();
      if (hover.classList.contains("show")) {
        const k = hover.textContent;
        (pts[k] ||= []).push([x, y]);
      }
    }
  const best = Object.entries(pts).sort((a, b) => b[1].length - a[1].length)[0];
  if (!best) return null;
  const [label, list] = best;
  const cx = Math.round(list.reduce((s, p) => s + p[0], 0) / list.length);
  const cy = Math.round(list.reduce((s, p) => s + p[1], 0) / list.length);

  for (let i = 0; i < 40; i++) { move(cx, cy); await frame(); }   // let the camera settle here
  return { x: cx, y: cy, label, samples: list.length, stillOnPanel: hover.classList.contains("show"), hoverLabelNow: hover.textContent };
});

const results = [];
const reset = () => page.evaluate(async () => {
  const p = document.querySelector(".project");
  if (p.classList.contains("open")) p.querySelector(".project-close").click();
  await new Promise(r => setTimeout(r, 500));
});
const opened = () => page.evaluate(() => document.querySelector(".project").classList.contains("open"));

for (const wander of [0, 4, 8, 12, 15]) {
  await reset();
  const t = await page.touchscreen.touchStart(hit.x, hit.y);
  if (wander) for (let i = 1; i <= 4; i++) await t.move(hit.x + Math.round((wander * i) / 4), hit.y + (i % 2 ? 1 : -1));
  await t.end();
  await new Promise(r => setTimeout(r, 900));
  results.push({ test: `touch tap, thumb wandered ${wander}px`, opened: await opened() });
}

await reset();
const sw = await page.touchscreen.touchStart(hit.x, hit.y);
for (let i = 1; i <= 8; i++) await sw.move(hit.x + i * 10, hit.y);
await sw.end();
await new Promise(r => setTimeout(r, 1500));
results.push({ test: "real 80px swipe (must NOT open)", opened: await opened() });

console.log(JSON.stringify({ url: URL, panel: hit.label, probeStillOnPanel: hit.stillOnPanel, results, pageErrors: errors }, null, 2));
await browser.close();
