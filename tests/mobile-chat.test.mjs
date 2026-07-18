import puppeteer from "puppeteer-core";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const URL = "http://localhost:5500";

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});

const page = await browser.newPage();
await page.emulate({
  name: "phone",
  viewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  userAgent:
    "Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36",
});

const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(URL, { waitUntil: "networkidle2" });
await page.evaluate(() => document.getElementById("enterMuted").click());
await new Promise((r) => setTimeout(r, 4000)); // let the carousel fly in and settle

const results = await page.evaluate(async () => {
  const canvas = document.querySelector("canvas");
  const hover = document.getElementById("hoverLabel");
  const project = document.querySelector(".project");
  const frame = () =>
    new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  const pe = (type, x, y) =>
    canvas.dispatchEvent(
      new PointerEvent(type, {
        clientX: x, clientY: y, bubbles: true,
        pointerId: 1, pointerType: "touch", isPrimary: true,
      })
    );

  // find a screen point that is genuinely over a panel (hover label proves the raycast hits)
  let hit = null;
  outer: for (let y = 300; y <= 620; y += 25) {
    for (let x = 60; x <= 330; x += 25) {
      pe("pointermove", x, y);
      await frame();
      if (hover.classList.contains("show")) {
        hit = { x, y, label: hover.textContent };
        break outer;
      }
    }
  }
  if (!hit) return { fatal: "no panel found under any probed point" };

  // ---- TEST 1: a jittery finger TAP must open the panel ----
  // This is the exact input that was broken: a still tap on a touchscreen still
  // emits a stream of small pointermoves. The old code SUMMED each one's offset
  // from the down-point, so these 8 wiggles scored ~26 "movement" against a
  // threshold of 8 and were judged a drag. Max-displacement scores 4.
  const jitter = [[1,1],[2,-1],[3,1],[2,2],[1,-2],[2,0],[3,1],[1,1]];
  const oldScore = jitter.reduce((s, [dx, dy]) => s + Math.abs(dx) + Math.abs(dy), 0);
  const newScore = Math.max(...jitter.map(([dx, dy]) => Math.abs(dx) + Math.abs(dy)));

  pe("pointerdown", hit.x, hit.y);
  for (const [dx, dy] of jitter) pe("pointermove", hit.x + dx, hit.y + dy);
  await frame();
  pe("pointerup", hit.x + 2, hit.y + 1);
  await frame();
  const tapOpened = project.classList.contains("open");
  const tapTitle = project.querySelector(".project-title")?.textContent?.trim() || null;

  // close again
  project.querySelector(".project-close").click();
  await frame();

  // ---- TEST 2: a real DRAG must still NOT open a panel (no false positives) ----
  pe("pointerdown", hit.x, hit.y);
  for (let i = 1; i <= 12; i++) pe("pointermove", hit.x + i * 6, hit.y);
  await frame();
  pe("pointerup", hit.x + 72, hit.y);
  await frame();
  const dragOpened = project.classList.contains("open");

  return {
    panelUnderFinger: hit.label,
    movementScore_oldCode: oldScore,   // vs threshold 8 → judged a DRAG → never opened
    movementScore_newCode: newScore,   // vs threshold 14 → judged a TAP
    TEST1_jitteryTapOpensPanel: tapOpened,
    TEST1_openedTitle: tapTitle,
    TEST2_realDragStillDoesNotOpen: dragOpened === false,
  };
});

// ---- TEST 3: the mobile chat ----
const chat = await page.evaluate(async () => {
  const fab = document.getElementById("chatFab");
  const ask = document.querySelector(".ask");
  const answer = document.querySelector(".ask-answer");
  const vis = (el) => getComputedStyle(el).display !== "none";

  const fabVisible = vis(fab);
  const askHiddenBefore = !vis(ask);

  fab.click();
  await new Promise((r) => setTimeout(r, 400));

  const box = ask.getBoundingClientRect();
  const abox = answer.getBoundingClientRect();
  return {
    launcherVisibleOnPhone: fabVisible,
    chatBarHiddenUntilTapped: askHiddenBefore,
    afterTap_chatBarVisible: vis(ask),
    afterTap_transcriptVisible: vis(answer) && answer.classList.contains("show"),
    greeting: answer.textContent.trim().slice(0, 60),
    chatBarWidthPx: Math.round(box.width),
    chatBarFitsScreen: box.left >= 0 && box.right <= window.innerWidth + 1,
    transcriptAboveBar: abox.bottom <= box.top + 1,
    inputFontSize: getComputedStyle(document.querySelector(".ask-input")).fontSize,
    inputIsFocused: document.activeElement === document.querySelector(".ask-input"),
  };
});

await page.screenshot({ path: "mobile-chat-open.png" });
await page.evaluate(() => document.getElementById("chatFab").click());
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: "mobile-closed.png" });

console.log(JSON.stringify({ carousel: results, chat, pageErrors: errors }, null, 2));
await browser.close();
