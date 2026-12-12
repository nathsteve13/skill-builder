// context-anatomy: build.mjs (copied into each build folder by new_build.mjs; run it there: `node build.mjs`).
// Reads story.json, facts.json and the build's own drawing module drawing.mjs (optional: without it the default
// machine below is drawn from story.json's parts), and writes ONE standalone index.html: every script, style and the
// data inlined; the only outside file is GSAP from cdnjs at one exact version. Guards stop the build (exit 1) when a
// part is not drawn, a placeholder names no fact, or a pointer names no "where" fact.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const GSAP_URL = "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js";
const HERE = dirname(fileURLToPath(import.meta.url));
const RT = join(HERE, "runtime");
const die = (m) => { console.error("build: " + m); log("fail " + m.split("\n")[0]); process.exit(1); };
const pad = (n) => String(n).padStart(2, "0");
function localIso(d = new Date()) {
  const o = -d.getTimezoneOffset(), s = o >= 0 ? "+" : "-", a = Math.abs(o);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${s}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}
function log(result) {
  let stage = "unknown";
  try { stage = JSON.parse(readFileSync(join(HERE, "build.json"), "utf8")).stage; } catch (e) { /* not a build folder */ }
  try { appendFileSync(join(HERE, "LOG.md"), `${localIso()} | ${stage} | build.mjs wrote index.html | ${result}\n`); } catch (e) { /* read-only */ }
}
if (+process.versions.node.split(".")[0] < 18) { console.error("build: Node 18 or newer is needed"); process.exit(1); }
const rd = (f) => readFileSync(join(HERE, f), "utf8");
for (const f of ["story.json", "facts.json"]) if (!existsSync(join(HERE, f))) die(`${f} is missing: write it with facts.mjs first`);
const story = JSON.parse(rd("story.json"));
const factsFile = JSON.parse(rd("facts.json"));
const k = await import(pathToFileURL(join(RT, "iso-kit.mjs")).href);

// ------------------------------------------------------------------ facts and placeholders
const F = {}, WHERE = {};
for (const f of factsFile.facts || []) { F[f.id] = f.display != null ? String(f.display) : String(f.value); if (f.kind === "where") WHERE[f.id] = F[f.id]; }
const PH = /\{\{([A-Za-z][A-Za-z0-9_-]{0,39})\}\}/g;
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const missing = new Set();
const plain = (s) => String(s == null ? "" : s).replace(PH, (m, id) => (id in F ? F[id] : (missing.add(id), m)));
const fact = (id) => (id in F ? `<tspan class="fact" data-fact="${id}">${esc(F[id])}</tspan>` : (missing.add(id), `{{${id}}}`));
const text = (s) => esc(s).replace(PH, (m, id) => fact(id));
const htmlText = (s) => esc(s).replace(PH, (m, id) => (id in F ? `<span class="fact" data-fact="${id}">${esc(F[id])}</span>` : (missing.add(id), m)));
(function walk(v) { if (typeof v === "string") plain(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") Object.values(v).forEach(walk); })(story);

// ------------------------------------------------------------------ the default machine: one station per part on a base plate
const STATION = { w: 54, d: 40 };
function defaultDrawing() {
  const parts = story.parts || [], n = Math.max(1, parts.length), cols = Math.min(n, 6), rows = Math.ceil(n / cols), GX = 104, GY = 116;
  const at = parts.map((p, i) => [(i % cols) * GX, Math.floor(i / cols) * GY]);
  const plate = { x: -GX / 2, y: -GY / 2 + 6, w: cols * GX, d: rows * GY - 12, r: 8 };
  const W = 1000, H = 640;
  const P = k.fitProjection([...k.boxCorners(plate, -16, 70)], W, H, { pad: 56, headroom: 30 });
  const byDepth = (list, f) => [...list].sort((a, b) => k.depthOf(f(a), P) - k.depthOf(f(b), P));
  const out = [];
  out.push(`<path class="iso-halo" d="${k.haloOf(plate, -16, 10, P)}"/>`);
  for (const [x, y] of byDepth(k.corners(plate, 20), (c) => [c[0], c[1], 0])) out.push(k.solidSvg(k.cylinder(x, y, 7, -16, 3, P, 24), { tone: "lo" }));
  out.push(k.solidSvg(k.slabOf(plate, -13, 13, P, 8, 1.4), { tone: "mid", inner: k.lineSvg(k.sideSeam(plate, -6, P, 8), { tone: "faint" }) }));
  out.push(k.lineSvg(k.planOutline(k.insetPlan(plate, 6), 0, P), { tone: "faint" }));
  // the route the workpiece takes: one wire per hand-off between parts, in step order
  const idx = Object.fromEntries(parts.map((p, i) => [p.id, i]));
  const seen = new Set();
  let prev = null;
  for (const s of story.steps || []) {
    const cur = idx[s.part];
    if (cur == null) continue;
    if (prev != null && prev !== cur && !seen.has(prev + ">" + cur)) {
      seen.add(prev + ">" + cur);
      const a = k.iso([at[prev][0], at[prev][1] + STATION.d / 2 + 4, 0], P), b = k.iso([at[cur][0], at[cur][1] + STATION.d / 2 + 4, 0], P);
      out.push(k.wireSvg(a, b, { tone: "mid", flow: true, size: 1.6 }));
    }
    prev = cur;
  }
  let org = 0;
  const order = byDepth(parts.map((p, i) => i), (i) => [at[i][0], at[i][1], 0]);
  for (const i of order) {
    const p = parts[i], [x, y] = at[i], kind = p.kind || "other", body = [];
    const base = { x: x - STATION.w / 2, y: y - STATION.d / 2, w: STATION.w, d: STATION.d, r: 4 };
    const cls = kind === "input" ? `origin o${(org++ % 5) + 1}` : "";
    body.push(k.solidSvg(k.slabOf(base, 0, 4, P, 4, 0.6), { tone: "lo" }));
    if (kind === "store") {
      for (let j = 0; j < 3; j++) body.push(k.solidSvg(k.cylinder(x, y, 16, 4 + j * 11, 10, P, 40, 0.6), { tone: "hi", lit: j === 2, inner: k.lineSvg(k.sideArc(x, y, 16, 9 + j * 11, P, 24), { tone: "faint" }) }));
    } else if (kind === "agent" || kind === "person") {
      body.push(k.solidSvg(k.slabOf({ x: x - 20, y: y + 2, w: 40, d: 14, r: 2 }, 4, 12, P, 3, 0.5), { tone: "mid" }));
      body.push(k.solidSvg(k.cylinder(x, y - 8, 7, 4, 22, P, 28, 0.6), { tone: "hi" }));
      body.push(k.solidSvg(k.cylinder(x, y - 8, 5, 26, 9, P, 28, 0.8), { tone: "hi", lit: true }));
    } else if (kind === "input" || kind === "file" || kind === "output") {
      body.push(k.solidSvg(k.slabOf({ x: x - 20, y: y - 14, w: 40, d: 28, r: 2 }, 4, 6, P, 3, 0.5), { tone: "mid" }));
      for (let j = 0; j < 3; j++) body.push(k.solidSvg(k.slabOf({ x: x - 15 + j, y: y - 10 + j, w: 28, d: 18, r: 1 }, 10 + j * 2.2, 1.2, P, 2), { tone: "hi", lit: j === 2 }));
    } else if (kind === "orchestrator") {
      body.push(k.solidSvg(k.slabOf({ x: x - 22, y: y - 14, w: 44, d: 28, r: 3 }, 4, 30, P, 4, 0.8), { tone: "mid" }));
      body.push(k.solidSvg(k.slabOf({ x: x - 16, y: y - 10, w: 32, d: 8, r: 1 }, 34, 14, P, 3, 0.5), { tone: "hi", lit: true }));
      body.push(k.dotsSvg(k.dotGrid(x - 12, y + 2, 4, 2, 7, 34, P), { size: 1.1, tone: "hi", pulse: true }));
    } else {
      body.push(k.solidSvg(k.slabOf({ x: x - 21, y: y - 15, w: 42, d: 30, r: 4 }, 4, 24, P, 5, 0.8), { tone: "mid", inner: k.lineSvg(k.sideSeam({ x: x - 21, y: y - 15, w: 42, d: 30, r: 4 }, 16, P, 5), { tone: "faint" }) }));
      body.push(k.solidSvg(k.cylinder(x, y, 10, 28, 6, P, 32, 0.6), { tone: "hi", lit: kind === "script" }));
      body.push(k.lineSvg(k.knurl(x, y, 10, 28, 34, 24, P), { tone: "lo" }));
    }
    const [nx, ny] = k.iso([x, y + STATION.d / 2, 0], P);
    body.push(`<text class="part-name" x="${nx.toFixed(1)}" y="${(ny + 22).toFixed(1)}" text-anchor="middle">${text(p.name)}</text>`);
    body.push(`<text class="part-kind" x="${nx.toFixed(1)}" y="${(ny + 34).toFixed(1)}" text-anchor="middle">${esc(kind)}</text>`);
    out.push(`<g class="part ${cls}" data-part="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(plain(p.name))}">${body.join("")}</g>`);
  }
  return { width: W, height: H, svg: out.join(""), cams: {}, anchors: {}, pieces: {}, css: "", script: "" };
}
// a generic break-down piece: a small block with a lit top
function defaultPiece(i) {
  const P = { origin: [0, 0], scale: 1.2 }, c = [k.solidSvg(k.slabOf({ x: -22, y: -15, w: 44, d: 30, r: 3 }, 0, 12, P, 4, 0.6), { tone: "mid" }), k.solidSvg(k.cylinder(0, 0, 8 + (i % 3) * 2, 12, 5, P, 28, 0.5), { tone: "hi", lit: true })];
  return c.join("");
}

// ------------------------------------------------------------------ draw
const ctx = { k, story, facts: F, fact, text, esc, plain, base: defaultDrawing };
let drawing;
if (existsSync(join(HERE, "drawing.mjs"))) {
  const mod = await import(pathToFileURL(join(HERE, "drawing.mjs")).href + "?t=" + Date.now());
  if (typeof mod.default !== "function") die("drawing.mjs must export a default function draw(ctx)");
  drawing = await mod.default(ctx);
} else drawing = defaultDrawing();
const need = ["width", "height", "svg"];
for (const f of need) if (drawing[f] == null) die(`drawing returned no ${f}`);
drawing.cams = drawing.cams || {}; drawing.anchors = drawing.anchors || {}; drawing.pieces = drawing.pieces || {};

// ------------------------------------------------------------------ guards
const bad = [];
const ids = new Set();
for (const p of story.parts || []) { if (ids.has(p.id)) bad.push(`part id ${p.id} twice`); ids.add(p.id); if (!new RegExp(`data-part="${p.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`).test(drawing.svg)) bad.push(`part ${p.id} is not drawn (no data-part="${p.id}")`); }
for (const s of story.steps || []) {
  if (s.part && !ids.has(s.part)) bad.push(`step ${s.id}: part ${s.part} is not in parts`);
  if (s.camera && !ids.has(s.camera)) bad.push(`step ${s.id}: camera ${s.camera} is not in parts`);
  for (const w of s.where || []) if (!(w in WHERE)) bad.push(`step ${s.id}: where ${w} is not a "where" fact`);
}
for (const b of story.breakdowns || []) if (!ids.has(b.part)) bad.push(`breakdown ${b.id}: part ${b.part} is not in parts`);
if (missing.size) bad.push(`placeholders name no fact: ${[...missing].join(", ")}`);
if (!(story.steps || []).length) bad.push("story.json has no steps yet");
if (bad.length) die("guards failed:\n  " + bad.join("\n  "));

// ------------------------------------------------------------------ assemble the page
const pieces = {};
for (const b of story.breakdowns || []) pieces[b.id] = b.pieces.map((pc, i) => ({ id: pc.id, svg: (drawing.pieces[b.id] || {})[pc.id] || defaultPiece(i) }));
const DATA = { story, facts: F, where: WHERE, view: [0, 0, drawing.width, drawing.height], cams: drawing.cams, anchors: drawing.anchors, pieces };
const stageSvg = k.figureSvg({ width: drawing.width, height: drawing.height, label: plain(story.title), body: drawing.svg });
const js = ["zoom.js", "sidebar.js", "breakdown.js", "story.js"].map((f) => readFileSync(join(RT, f), "utf8")).join("\n") + "\n" + (drawing.script || "") + "\nwindow.CA.boot();\n";
const css = k.ISO_CSS + readFileSync(join(RT, "shell.css"), "utf8") + (drawing.css || "");
const parts = {
  "<!--CA:TITLE_TEXT-->": esc(plain(story.title)),
  "<!--CA:GSAP_URL-->": GSAP_URL,
  "<!--CA:TITLE-->": htmlText(story.title),
  "<!--CA:CASE-->": htmlText(story.case_label || ""),
  "<!--CA:STAGE-->": stageSvg,
  "/*CA:CSS*/": css.replace(/<\/style/gi, "<\\/style"),
  "/*CA:DATA*/": JSON.stringify(DATA).replace(/</g, "\\u003c"),
  "/*CA:JS*/": js.replace(/<\/script/gi, "<\\/script"),
};
let html = readFileSync(join(RT, "shell.html"), "utf8");
for (const [m, v] of Object.entries(parts)) { if (!html.includes(m)) die("shell.html lost the marker " + m); html = html.split(m).join(v); }
writeFileSync(join(HERE, "index.html"), html);
const msg = `ok ${story.parts.length} parts, ${story.steps.length} steps, ${(story.breakdowns || []).length} break-downs, ${Math.round(html.length / 1024)} KB`;
log(msg);
console.log("build: " + msg + " -> " + join(HERE, "index.html"));
