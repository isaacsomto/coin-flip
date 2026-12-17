// ─────────────────────────────────────────────────────────────
// One button: flip the coin, and the side that comes up takes the screen until the next flip.
// ─────────────────────────────────────────────────────────────
(() => {
  const $ = (q) => document.querySelector(q), words = [...document.querySelectorAll(".word")], rings = [...document.querySelectorAll(".ripples i")];
  const table = $(".table"), flood = $(".flood"), go = $(".go"), status = $("[role=status]");

  // ═════════ Sound: recordings of real coins (off if the site's sound is off) ═════════
  // All CC0, from Freesound. flick-1…4: thumb flicks cut from sorce's "coin,flip,toss,ring,metal,flick,catch" (425130).
  // land-1, 2: a silver quarter landing on a desk, D.S.G.'s "Silver Quarter" 4 and 2 (423342, 423340)
  let ac = null, out = null, sound = true; try { sound = localStorage.getItem("sound") !== "off"; } catch {}
  const clips = { flick: [], land: [] }, last = {};
  if (window.OfflineAudioContext) for (const [kind, n] of [["flick", 4], ["land", 2]]) for (let i = 1; i <= n; i++)
    fetch(`sound/${kind}-${i}.wav`).then((r) => r.arrayBuffer()).then((b) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b)).then((b) => clips[kind].push(b)).catch(() => {});
  function wakeAudio() {
    if (!sound) return;
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}   // iPhones: play even with the silent switch on, like a video would
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    if (!ac) { ac = new A(); out = ac.createGain(); out.gain.value = .6; out.connect(ac.destination); }
    if (ac.state === "suspended") ac.resume();
  }
  // plays a take, never the same one twice running. from: skips into it, past the strike, so only the ring is heard, eased in over `ease`
  // rate: a little under 1 plays it slower and deeper, as a bigger, heavier coin would sound
  function play(kind, v, { rate = 1, from = 0, ease = 0 } = {}) {
    const all = clips[kind]; if (!sound || !ac || !all.length) return;
    const left = all.filter((b) => b !== last[kind]), b = last[kind] = left[Math.floor(Math.random() * left.length)] || all[0];
    const t = ac.currentTime, n = ac.createBufferSource(), g = ac.createGain(); n.buffer = b; n.playbackRate.value = rate * (.985 + Math.random() * .03);
    g.gain.setValueAtTime(ease ? 0 : v, t); if (ease) g.gain.linearRampToValueAtTime(v, t + ease);
    n.connect(g).connect(out); n.start(t, from);
  }
  const DEEP = .8;
  const flick = () => play("flick", .8, { rate: DEEP });
  // the spin: the same coin's ring, without the strike, breathing once each time it turns over. speed: half turns a second
  const turn = (speed) => play("flick", .25 + .12 * Math.min(3, speed), { rate: DEEP, from: .035, ease: .05 });
  const land = () => play("land", .75, { rate: .88 });
  const graze = (v) => { if (ac?.state === "running") play("flick", v, { rate: DEEP, from: .012, ease: .012 }); };

  // ═════════ Flipping ═════════
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // rings spread from the coin's edge, quick then slowing, each one wider apart and fainter than the last
  function ripple(n, strength, reach) {
    if (reduce) return;
    rings.slice(0, n).forEach((el, i) => { el.getAnimations().forEach((a) => a.cancel());
      el.animate([{ transform: "scale(.36)", opacity: 0 }, { opacity: strength * (1 - i * .28), offset: .1 }, { transform: `scale(${reach - i * .12})`, opacity: 0 }], { duration: 1900 + i * 250, delay: i * 190, easing: "cubic-bezier(.16, .7, .3, 1)", fill: "backwards" }); });
  }
  let flying = true;                            // nothing to flip until the coin has loaded
  function flip() {
    if (flying) return; flying = true; wakeAudio(); hideHint(); table.dataset.phase = "air"; status.textContent = "";
    flood.classList.remove("is-on"); ripple(1, .75, 1.2);
    const side = crypto.getRandomValues(new Uint8Array(1))[0] & 1 ? "heads" : "tails";
    Coin.toss(side, { onFlick: flick, onTurn: turn, onHit: land, onLand: () => tell(side) });
  }
  let tell = function (side) {
    flying = false; table.dataset.phase = "told"; ripple(3, 1, 1.7); flood.dataset.side = side;
    words.forEach((x) => x.classList.toggle("is-up", x.dataset.side === side));
    flood.classList.add("is-on"); status.textContent = side === "heads" ? "Heads" : "Tails";
  };
  go.onclick = flip;
  const touch = $(".touch"); touch.onclick = flip;
  touch.onmousedown = (e) => e.preventDefault();      // never takes the focus: the keyboard belongs to Flip and the space bar
  touch.onpointerdown = () => { if (!flying) Coin.press(true); };
  for (const e of ["pointerup", "pointerleave", "pointercancel"]) touch.addEventListener(e, () => Coin.press(false));
  // brushing it with the cursor: a light ting on touching the coin, and fainter ones as it glides across.
  // Browsers keep a page silent until the first click or key, so it starts after that
  let hx = 0, hy = 0;
  const brush = (e, v) => { hx = e.clientX; hy = e.clientY; graze(v); };
  touch.addEventListener("pointerenter", (e) => { if (e.pointerType !== "mouse" || flying) return; wakeAudio(); brush(e, .22); });
  touch.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && !flying && Math.hypot(e.clientX - hx, e.clientY - hy) > touch.offsetWidth * .38) brush(e, .1); });
  for (const e of ["pointerdown", "keydown"]) addEventListener(e, wakeAudio, { once: true, capture: true });
  // the hint: a little "Flip me" that pops up by the cursor on the coin, trailing it and leaning as it moves.
  // Phones can't hover, so there it waits under the coin, bobbing, until the first flip ever
  const hint = $(".hint"), mouse = { x: 0, y: 0, in: false }; let hx_ = 0, hy_ = 0, lean = 0, hintRaf = 0, hinted = false;
  try { hinted = localStorage.getItem("coin-hinted") === "1"; } catch {}
  function follow() {
    hintRaf = 0; const tx = mouse.x + 16, ty = mouse.y + 18, k = reduce ? 1 : .22, vx = (tx - hx_) * k;
    hx_ += vx; hy_ += (ty - hy_) * k; lean += (Math.max(-14, Math.min(14, vx * 1.4)) - lean) * .2;
    hint.style.transform = `translate(${hx_}px, ${hy_}px) rotate(${lean}deg)`;
    if (mouse.in || Math.abs(tx - hx_) + Math.abs(lean) > .3) hintRaf = requestAnimationFrame(follow);
  }
  touch.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse") return; mouse.x = hx_ = e.clientX; mouse.y = hy_ = e.clientY; mouse.in = true;
    if (!flying) hint.classList.add("is-on"); if (!hintRaf) follow();
  });
  touch.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse") return; mouse.x = e.clientX; mouse.y = e.clientY; if (!hintRaf) follow(); });
  touch.addEventListener("pointerleave", () => { mouse.in = false; hint.classList.remove("is-on"); });
  function hideHint() {
    hint.classList.remove("is-on");
    if (hint.classList.contains("is-pinned")) { try { localStorage.setItem("coin-hinted", "1"); } catch {} setTimeout(() => hint.classList.remove("is-pinned"), 300); }
  }
  if (!hinted && matchMedia("(hover: none)").matches) Coin.ready.then(() => { hint.classList.add("is-pinned"); hint.offsetWidth; hint.classList.add("is-on"); });
  // after the coin lands, the hint comes back if the cursor is still on it
  const told = tell; tell = (side) => { told(side); if (mouse.in) hint.classList.add("is-on"); };

  // the speaker in the corner: sound on or off, remembered. Turning it on plays a soft touch of the coin, so you know it works
  const speaker = $(".sound"), showSound = () => speaker.setAttribute("aria-pressed", String(sound)); showSound();
  speaker.onclick = () => {
    sound = !sound; try { localStorage.setItem("sound", sound ? "on" : "off"); } catch {} showSound();
    if (sound) { wakeAudio(); play("flick", .3, { rate: DEEP, from: .012, ease: .012 }); }
  };
  addEventListener("keydown", (e) => { if (e.key === " " && !e.repeat && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); flip(); } });
  Coin.ready.then(() => { flying = false; });
})();
