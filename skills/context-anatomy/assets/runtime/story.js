// context-anatomy runtime: story.js. ONE Story timeline for the whole page. Every step of story.json is a segment;
// its end is a marker (a label s1..sN on the GSAP master timeline when GSAP is loaded). The camera, the workpiece and
// the part lights are a pure function of the Story time, so the scrubber and the machine can never disagree. Play runs
// the time forward and pauses by itself at the next marker, where the step's sidebar opens; "Play through" runs on.
// Prev/Next and the ticks jump to markers; speed Slow/Normal/Fast; #story=n deep-links to a step. Reduced motion:
// Play jumps from marker to marker. A drawing may add its own tweens per step through window.CA_MOTION[stepId].
(function () {
  const CA = window.CA, D = CA.D, S = D.story, $ = CA.$, $$ = CA.$$, esc = CA.esc, txt = CA.txt, svg = CA.svg;
  const STEPS = S.steps, N = STEPS.length, NS = "http://www.w3.org/2000/svg";
  const DUR = STEPS.map((s) => Math.max(1, Math.min(8, Number(s.duration) || 2.4)));
  const LAB = []; let acc = 0; DUR.forEach((d, i) => { acc += d; LAB[i] = +acc.toFixed(4); });
  const TOTAL = LAB[N - 1];
  const VIEW = { x: D.view[0], y: D.view[1], w: D.view[2], h: D.view[3] };
  const partEl = (id) => svg.querySelector(`[data-part="${CSS.escape(id)}"]`);
  const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const clamp = (v) => Math.max(0, Math.min(1, v));
  let CAMS = {}, ANCH = {}, WPL = [];
  function measure() {
    CAMS = {}; ANCH = {};
    for (const p of S.parts) {
      const el = partEl(p.id); let b = null;
      try { b = el ? el.getBBox() : null; } catch (e) { b = null; }
      if (D.cams[p.id]) { const [x, y, w, h] = D.cams[p.id]; CAMS[p.id] = { x, y, w, h }; }
      else if (b) { const w = Math.max(b.width * 1.8, VIEW.w * 0.3), h = Math.max(b.height * 1.8, VIEW.h * 0.3); CAMS[p.id] = { x: b.x + b.width / 2 - w / 2, y: b.y + b.height / 2 - h / 2, w, h }; }
      if (D.anchors[p.id]) ANCH[p.id] = D.anchors[p.id];
      else if (b) ANCH[p.id] = [b.x + b.width / 2, b.y + b.height * 0.2];
    }
  }
  const camOf = (i) => (i < 0 || !STEPS[i].camera || !CAMS[STEPS[i].camera] ? VIEW : CAMS[STEPS[i].camera]);
  const anchorOf = (i) => { for (let j = Math.max(0, i); j >= 0; j--) if (ANCH[STEPS[j].part]) return ANCH[STEPS[j].part]; return [VIEW.x + VIEW.w / 2, VIEW.y + VIEW.h / 2]; };
  // the one workpiece: a card that rides from part to part; its label is what it has become at that step. It keeps
  // about the same size on screen while the camera zooms in.
  const wp = document.createElementNS(NS, "g"); wp.id = "ca-wp";
  const ww = VIEW.w * 0.11, wh = VIEW.w * 0.028, fs = Math.max(6, VIEW.w * 0.0105);
  wp.innerHTML = `<path class="wp-pin" d="M0 0L${-wh * 0.35} ${-wh * 0.7}H${wh * 0.35}Z"/><rect class="wp-card" x="${-ww / 2}" y="${-wh * 0.7 - wh}" width="${ww}" height="${wh}" rx="${wh * 0.25}"/><text class="wp-t" x="0" y="${-wh * 0.7 - wh * 0.32}" text-anchor="middle" font-size="${fs}"></text>`;
  if (S.workpiece !== false) svg.appendChild(wp);
  { let last = S.workpiece_start || ""; WPL = STEPS.map((s) => (last = s.workpiece != null ? s.workpiece : last)); }

  // ------------------------------------------------------------------ the master timeline and the time -> picture map
  let t = 0, master = null;
  function buildMaster() {
    if (!CA.hasGsap()) return;
    if (master) master.kill();
    master = gsap.timeline({ paused: true });
    STEPS.forEach((s, i) => { const at = i ? LAB[i - 1] : 0; const M = window.CA_MOTION; if (M && typeof M[s.id] === "function") { try { M[s.id](master, at, DUR[i], api); } catch (e) { console.warn("motion " + s.id + ": " + e.message); } } master.addLabel("s" + (i + 1), LAB[i]); });
    master.set({}, {}, TOTAL);
  }
  const stepAt = (x) => { for (let i = 0; i < N; i++) if (LAB[i] >= x - 1e-4) return i; return N - 1; };
  const atMarker = (x) => Math.abs(LAB[stepAt(x)] - x) < 2e-3;
  let lit = null, lastKey = "";
  function picture(x) {
    const i = stepAt(x), s0 = i ? LAB[i - 1] : 0, p = clamp((x - s0) / DUR[i]);
    const a = camOf(i - 1), b = camOf(i), e = ease(clamp(p / 0.45)), lw = Math.exp(Math.log(a.w) + (Math.log(b.w) - Math.log(a.w)) * e), lh = (lw * (a.h + (b.h - a.h) * e)) / (a.w + (b.w - a.w) * e);
    const cx = a.x + a.w / 2 + (b.x + b.w / 2 - a.x - a.w / 2) * e, cy = a.y + a.h / 2 + (b.y + b.h / 2 - a.y - a.h / 2) * e;
    CA.fit({ x: cx - lw / 2, y: cy - lh / 2, w: lw, h: lh }); CA.setVB();
    const A = anchorOf(i - 1), B = anchorOf(i), e2 = ease(clamp((p - 0.25) / 0.6));
    wp.setAttribute("transform", `translate(${(A[0] + (B[0] - A[0]) * e2).toFixed(2)} ${(A[1] + (B[1] - A[1]) * e2).toFixed(2)}) scale(${Math.max(0.35, Math.min(1, lw / VIEW.w)).toFixed(4)})`);
    const label = txt(p >= 0.85 || i === 0 ? WPL[i] : WPL[i - 1]);
    wp.style.display = label ? "" : "none";
    const key = i + "|" + label;
    if (key !== lastKey) {
      lastKey = key; $("text", wp).textContent = CA.cut(label, 22);
      if (lit) lit.classList.remove("on");
      lit = STEPS[i].part ? partEl(STEPS[i].part) : null; if (lit) lit.classList.add("on");
    }
  }
  function seek(x) { t = Math.max(0, Math.min(TOTAL, x)); if (master) master.time(t); picture(t); ui(t); }

  // ------------------------------------------------------------------ the Story bar
  const bar = $("#sbar"), scrub = $("#scrub"), btnPlay = $("#stPlay"), sN = $("#stN"), sT = $("#stT"), ticksBox = $("#stTicks");
  ticksBox.innerHTML = LAB.map((x, i) => `<button type="button" class="stick${STEPS[i].branch ? " branch" : ""}" data-i="${i}" style="--p:${(x / TOTAL).toFixed(5)}" aria-label="Step ${i + 1}: ${esc(txt(STEPS[i].title))}" data-n="${i + 1} · ${esc(txt(STEPS[i].title))}"></button>`).join("");
  $$(".stick", ticksBox).forEach((b) => (b.onclick = () => jump(+b.dataset.i)));
  let lastStep = -1;
  function ui(x) {
    const i = stepAt(x);
    scrub.value = Math.round((x / TOTAL) * 10000);
    scrub.style.setProperty("--fill", ((x / TOTAL) * 100).toFixed(2) + "%");
    scrub.setAttribute("aria-valuetext", `Step ${i + 1} of ${N}: ${txt(STEPS[i].title)}`);
    sN.textContent = `${i + 1} / ${N}`; sT.textContent = txt(STEPS[i].title);
    const T = $$(".stick", ticksBox);
    if (i !== lastStep) { T.forEach((b, j) => { b.classList.toggle("cur", j === i); b.classList.toggle("done", j < i); }); lastStep = i; }
    T[i].classList.toggle("done", atMarker(x));
  }
  let playing = false, raf = 0, speed = 1, thru = false, target = 0, lastTs = 0, seen = 0;
  function setPlaying(on) { playing = on; btnPlay.setAttribute("aria-label", on ? "Pause" : "Play"); btnPlay.innerHTML = on ? "&#10074;&#10074; <span>Pause</span>" : "&#9654; <span>Play</span>"; bar.classList.toggle("playing", on); }
  function pause() { if (raf) cancelAnimationFrame(raf); raf = 0; if (playing) setPlaying(false); }
  const hash = (i) => history.replaceState(null, "", `#story=${i + 1}`);
  function arrive(i, quiet) { pause(); seek(LAB[i]); CA.side.openStep(i, quiet); hash(i); }
  function run(to, dur, done) {
    // time runs forward by the clock (dur null) or eases to a marker in dur seconds (a jump)
    const from = t, t0 = performance.now(); lastTs = t0;
    const tick = (now) => {
      let x;
      if (dur == null) { x = Math.min(to, t + (Math.min(0.1, (now - lastTs) / 1000)) * speed); lastTs = now; }
      else x = from + (to - from) * ease(clamp((now - t0) / 1000 / dur));
      seek(x);
      if (thru && dur == null) { const j = stepAt(x); if (j !== seen && LAB[seen] <= x + 1e-6) { CA.side.openStep(seen, true); seen = j; } }
      if (Math.abs(x - to) < 1e-9) { raf = 0; done(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  function play() {
    if (playing) return;
    CA.zoom.resetZoom(); if (CA.bd && CA.bd.isOpen) CA.bd.close();
    if (t >= TOTAL - 1e-3) seek(0);
    const i = Math.min(N - 1, atMarker(t) ? stepAt(t) + 1 : stepAt(t));
    if (CA.reduced()) { arrive(i); return; }
    target = thru ? TOTAL : LAB[i]; seen = stepAt(t);
    setPlaying(true);
    run(target, null, () => { setPlaying(false); arrive(stepAt(target)); });
  }
  function toggle() { if (playing) pause(); else play(); }
  function jump(j) {
    j = Math.max(0, Math.min(N - 1, j)); pause(); CA.zoom.resetZoom();
    if (CA.reduced() || Math.abs(LAB[j] - t) > 12) { arrive(j); return; }
    run(LAB[j], 0.5, () => arrive(j));
  }
  const next = () => jump(atMarker(t) ? stepAt(t) + 1 : stepAt(t));
  const prev = () => { const i = stepAt(t); if (i === 0) { pause(); seek(0); return; } jump(i - 1); };
  btnPlay.onclick = toggle; $("#stNext").onclick = next; $("#stPrev").onclick = prev;
  // the scrubber has 10,000 positions: a position within one of a marker lands exactly on that marker
  scrub.addEventListener("input", () => { pause(); let x = (+scrub.value / 10000) * TOTAL; const j = LAB.reduce((b, y, k) => (Math.abs(y - x) < Math.abs(LAB[b] - x) ? k : b), 0); if (Math.abs(LAB[j] - x) <= TOTAL / 10000 + 1e-9) x = LAB[j]; seek(x); });
  scrub.addEventListener("change", () => { const i = stepAt(t); CA.side.openStep(i, true); hash(i); });
  scrub.addEventListener("keydown", (ev) => { if (ev.key === "ArrowRight" || ev.key === "ArrowUp") { ev.preventDefault(); next(); } else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") { ev.preventDefault(); prev(); } else if (ev.key === " ") { ev.preventDefault(); toggle(); } });
  $("#stThru").onchange = (ev) => { thru = ev.target.checked; if (playing) { pause(); play(); } };
  function setSpeed(v) { speed = Math.max(0.1, Math.min(16, +v || 1)); $$(".speeds button").forEach((x) => x.setAttribute("aria-pressed", +x.dataset.sp === speed)); }
  $$(".speeds button").forEach((b) => (b.onclick = () => setSpeed(+b.dataset.sp)));
  document.addEventListener("keydown", (ev) => {
    if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey || (CA.bd && CA.bd.isOpen)) return;
    const tg = ev.target;
    if (tg.closest && tg.closest("input,select,textarea,#side") && tg !== scrub) return;
    if (ev.key === " " && !(tg.closest && tg.closest("button,[role=button]"))) { ev.preventDefault(); toggle(); }
    else if (ev.key === "ArrowRight") { ev.preventDefault(); next(); }
    else if (ev.key === "ArrowLeft") { ev.preventDefault(); prev(); }
  });
  // a click on a part of the machine opens that part's sidebar
  svg.addEventListener("click", (ev) => { const p = ev.target.closest("[data-part]"); if (!p) return; pause(); CA.side.openPart(p.dataset.part); });
  svg.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { const p = ev.target.closest("[data-part]"); if (p) { ev.preventDefault(); pause(); CA.side.openPart(p.dataset.part); } } });
  const refit = () => picture(t);
  (function sizes() {
    const set = () => { const r = document.documentElement.style; r.setProperty("--hudH", $("#hud").offsetHeight + "px"); r.setProperty("--barH", $("#sbar").offsetHeight + "px"); refit(); };
    if (typeof ResizeObserver !== "undefined") { const ro = new ResizeObserver(set); ro.observe($("#hud")); ro.observe($("#sbar")); ro.observe($("#stage")); }
    window.addEventListener("resize", set); set();
  })();
  const fromHash = () => { const m = /story=(\d+)/.exec(location.hash); return m ? Math.max(1, Math.min(N, +m[1])) - 1 : null; };
  window.addEventListener("hashchange", () => { const n = fromHash(); if (n != null) arrive(n); else if (CA.bd) CA.bd.fromHash(); });
  const api = { STEPS, N, LAB, TOTAL, DUR, time: () => t, get playing() { return playing; }, get master() { return master; }, get speed() { return speed; },
    seek, play, pause, toggle, jump, next, prev, arrive, stepAt, atMarker, refit, setSpeed, ready: false };
  CA.story = api;
  if (CA.hasGsap()) { const mm = gsap.matchMedia(); mm.add("(prefers-reduced-motion: reduce)", () => { pause(); }); }
  CA.boot = () => {
    measure(); buildMaster(); seek(0);
    const n = fromHash();
    if (n != null) arrive(n);
    else if (/breakdown=/.test(location.hash) && CA.bd) { CA.side.openStep(0, true); CA.bd.fromHash(); }
    else CA.side.openStep(0, true);
    api.ready = true; window.__caReady = true;
  };
})();
