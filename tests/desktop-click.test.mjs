import puppeteer from "puppeteer-core";
const URL = process.argv[2] || "http://localhost:5500";
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: "new",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  protocolTimeout: 600000,
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", e => errors.push(String(e)));
await page.goto(URL, { waitUntil: "networkidle2" });
await page.evaluate(() => document.getElementById("enterMuted").click());
await new Promise(r => setTimeout(r, 5000));

// aim at a panel centroid, settled — same method as the phone test
const hit = await page.evaluate(async () => {
  const canvas = document.querySelector("canvas");
  const hover = document.getElementById("hoverLabel");
  const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const move = (x, y) => canvas.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y, bubbles: true, pointerId: 1, pointerType: "mouse", isPrimary: true }));
  const pts = {};
  for (let y = 300; y <= 680; y += 55)
    for (let x = 240; x <= 1200; x += 70) {
      move(x, y); await frame();
      if (hover.classList.contains("show")) (pts[hover.textContent] ||= []).push([x, y]);
    }
  const best = Object.entries(pts).sort((a, b) => b[1].length - a[1].length)[0];
  if (!best) return null;
  const [label, list] = best;
  const cx = Math.round(list.reduce((s, p) => s + p[0], 0) / list.length);
  const cy = Math.round(list.reduce((s, p) => s + p[1], 0) / list.length);
  for (let i = 0; i < 30; i++) { move(cx, cy); await frame(); }
  return { x: cx, y: cy, label, stillOnPanel: hover.classList.contains("show") };
});

const opened = () => page.evaluate(() => document.querySelector(".project").classList.contains("open"));
const reset  = () => page.evaluate(async () => { const p = document.querySelector(".project"); if (p.classList.contains("open")) p.querySelector(".project-close").click(); await new Promise(r => setTimeout(r, 400)); });

const out = [];
// REAL mouse click through CDP (full native down/up/click sequence)
await reset();
await page.mouse.move(hit.x, hit.y);
await page.mouse.click(hit.x, hit.y);
await new Promise(r => setTimeout(r, 900));
out.push({ test: "real mouse click on panel", opened: await opened() });

// real mouse drag must still spin, not open
await reset();
await page.mouse.move(hit.x, hit.y);
await page.mouse.down();
for (let i = 1; i <= 10; i++) await page.mouse.move(hit.x + i * 9, hit.y);
await page.mouse.up();
await new Promise(r => setTimeout(r, 1200));
out.push({ test: "real 90px mouse drag (must NOT open)", opened: await opened() });

const ui = await page.evaluate(() => ({
  chatLauncherHiddenOnDesktop: getComputedStyle(document.getElementById("chatFab")).display === "none",
  askBarStillOpen: getComputedStyle(document.querySelector(".ask")).display !== "none",
  musicCreditVisible: getComputedStyle(document.querySelector(".credit")).display !== "none",
}));
console.log(JSON.stringify({ url: URL, panel: hit.label, settled: hit.stillOnPanel, results: out, ui, pageErrors: errors }, null, 2));
await browser.close();
