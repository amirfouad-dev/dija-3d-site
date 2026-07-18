/* DIJA — shared feedback + lead capture card.
   Injected under a tool's result AFTER it renders. Private: nothing collected
   here is ever shown publicly — it is only readable from /admin.

   Usage:  DijaFeedback.mount(hostEl, { tool: "check", target: "example.com", result: "B" })
   Calling mount() again for the same tool+target is a no-op (no nagging). */
(function () {
  const ENDPOINT = "/api/feedback";
  const seen = new Set();

  const CSS = `
  .dj-fb { margin: 34px auto 0; max-width: 560px; border: 1px solid var(--line, rgba(140,160,220,0.16));
    border-radius: 18px; padding: 24px 22px; text-align: center;
    background: rgba(255,255,255,0.028); font-family: "Space Grotesk", sans-serif; }
  .dj-fb-q { font: 700 12px "Orbitron", sans-serif; letter-spacing: 0.18em; color: var(--fg, #eef2ff); }
  .dj-fb-sub { font-size: 12px; color: var(--muted, #8fa3c8); margin-top: 7px; line-height: 1.5; }
  .dj-fb-stars { display: flex; gap: 6px; justify-content: center; margin: 16px 0 2px; }
  .dj-fb-star { cursor: pointer; font-size: 30px; line-height: 1; color: rgba(140,160,220,0.3);
    background: none; border: 0; padding: 2px 3px; transition: color .15s ease, transform .15s ease; }
  .dj-fb-star:hover { transform: translateY(-2px); }
  .dj-fb-star.on { color: #ffc857; text-shadow: 0 0 14px rgba(255,200,87,0.5); }
  .dj-fb-more { display: none; margin-top: 16px; text-align: left; }
  .dj-fb-more.open { display: block; }
  .dj-fb input[type="text"], .dj-fb input[type="email"] {
    width: 100%; background: rgba(255,255,255,0.05); border: 1px solid var(--line, rgba(140,160,220,0.16));
    border-radius: 11px; color: var(--fg, #eef2ff); font: 400 14px "Space Grotesk", sans-serif;
    padding: 12px 14px; outline: none; margin-bottom: 10px; }
  .dj-fb input:focus { border-color: rgba(0,240,255,0.5); }
  .dj-fb-consent { display: flex; gap: 9px; align-items: flex-start; font-size: 12px;
    color: var(--muted, #8fa3c8); line-height: 1.45; cursor: pointer; margin: 4px 0 16px; }
  .dj-fb-consent input { margin-top: 1px; accent-color: #00f0ff; flex: none; }
  .dj-fb-send { font: 700 11px "Orbitron", sans-serif; letter-spacing: 0.16em; color: #030014;
    cursor: pointer; background: linear-gradient(120deg, #00f0ff, #7ae7ff); border: 0;
    border-radius: 11px; padding: 13px 24px; width: 100%; }
  .dj-fb-send:disabled { opacity: .5; cursor: wait; }
  .dj-fb-done { font-size: 13.5px; color: #00e676; line-height: 1.55; }
  .dj-fb-err { font-size: 12.5px; color: #ff4d6d; margin-top: 10px; }
  .dj-fb-fine { font-size: 10.5px; color: var(--muted, #8fa3c8); margin-top: 12px; letter-spacing: .04em; opacity: .8; }
  `;

  function css() {
    if (document.getElementById("dj-fb-css")) return;
    const s = document.createElement("style");
    s.id = "dj-fb-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function mount(host, ctx) {
    if (!host) return;
    const key = ctx.tool + "|" + (ctx.target || "");
    if (seen.has(key)) return;
    seen.add(key);
    css();

    const box = document.createElement("section");
    box.className = "dj-fb";
    box.innerHTML = `
      <div class="dj-fb-q">WAS THIS USEFUL?</div>
      <div class="dj-fb-sub">Honest answers only — it tells us what to fix next.</div>
      <div class="dj-fb-stars"></div>
      <div class="dj-fb-more">
        <input type="text" class="dj-fb-note" maxlength="300" placeholder="What could be better? (optional)" />
        <input type="email" class="dj-fb-mail" placeholder="Your email — if you'd like the full report sent to you (optional)" />
        <label class="dj-fb-consent">
          <input type="checkbox" class="dj-fb-ok" />
          <span>You can email me occasional tips and offers from DIJA TECHNOLOGIES. No spam, unsubscribe anytime.</span>
        </label>
        <button class="dj-fb-send" type="button">SEND</button>
        <div class="dj-fb-fine">Your rating and comment go straight to the team — they are never published on this site.</div>
      </div>`;

    let rating = 0;
    const starsWrap = box.querySelector(".dj-fb-stars");
    const more = box.querySelector(".dj-fb-more");
    const stars = [];
    for (let i = 1; i <= 5; i++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "dj-fb-star";
      b.textContent = "★";
      b.setAttribute("aria-label", i + " star" + (i > 1 ? "s" : ""));
      b.addEventListener("click", () => {
        rating = i;
        paint(i);
        more.classList.add("open");
      });
      b.addEventListener("mouseenter", () => paint(i));
      b.addEventListener("mouseleave", () => paint(rating));
      stars.push(b);
      starsWrap.appendChild(b);
    }
    function paint(n) {
      stars.forEach((s, idx) => s.classList.toggle("on", idx < n));
    }

    const send = box.querySelector(".dj-fb-send");
    send.addEventListener("click", async () => {
      const email = box.querySelector(".dj-fb-mail").value.trim();
      const consent = box.querySelector(".dj-fb-ok").checked;
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        return fail("That email doesn't look right — check it, or leave it blank.");
      }
      send.disabled = true;
      const payload = {
        tool: ctx.tool,
        target: (ctx.target || "").slice(0, 300),
        result: String(ctx.result == null ? "" : ctx.result).slice(0, 40),
        rating: rating,
        note: box.querySelector(".dj-fb-note").value.trim().slice(0, 300),
        email: email,
        consent: consent,
      };
      try {
        const res = await fetch(ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Could not send.");
        if (window.umami) umami.track("feedback", { tool: ctx.tool, rating: rating });
        box.innerHTML =
          '<div class="dj-fb-done">✓ Thank you — that genuinely helps.' +
          (email ? "<br />We'll be in touch at " + escapeHtml(email) + "." : "") +
          "</div>";
      } catch (err) {
        send.disabled = false;
        fail(err.message || "Could not send — try again in a moment.");
      }
    });

    function fail(msg) {
      let e = box.querySelector(".dj-fb-err");
      if (!e) {
        e = document.createElement("div");
        e.className = "dj-fb-err";
        more.appendChild(e);
      }
      e.textContent = msg;
    }

    function escapeHtml(s) {
      const d = document.createElement("div");
      d.textContent = s;
      return d.innerHTML;
    }

    host.appendChild(box);
  }

  window.DijaFeedback = { mount };
})();
