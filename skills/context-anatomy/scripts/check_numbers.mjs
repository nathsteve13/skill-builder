#!/usr/bin/env node
// context-anatomy: check_numbers.mjs <build folder>. No browser. Check id: numbers.
// Passes only when (1) every fact in facts.json re-reads from its source with the same digits (thousands
// separators removed) or a declared rounding of them; (2) every digit run in story.json's text is a fact placeholder
// {{ID}} or sits inside one of the at most 20 ui_numbers strings; (3) every digit run in index.html's visible text
// (HTML and SVG text; attributes, <head>, scripts and styles excluded; entities decoded) is inside a data-fact element
// that shows exactly that fact's display, or inside a ui_numbers string. The step counter is drawn at run time and is
// the one allowed exception. Writes checks/numbers.json, then counts the run with `new_build.mjs attempt <build> numbers`.
// Exit 0 pass, 1 fail, 2 usage error.
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkFact, loadFacts, PH, rootOf, storyStrings, strayDigits } from "./facts.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const pad = (n) => String(n).padStart(2, "0");
function localIso(d = new Date()) {
  const o = -d.getTimezoneOffset(), s = o >= 0 ? "+" : "-", a = Math.abs(o);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${s}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", minus: "−", ndash: "–", mdash: "—", hellip: "…", middot: "·", times: "×", rarr: "→", larr: "←" };
export function decode(s) {
  return s.replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
    .replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? " ");
}
// the visible text of a page: one string per text node, after fact elements are checked and blanked
export function visibleText(html, F, problems) {
  let body = html.replace(/<head[\s\S]*?<\/head>/i, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ");
  body = body.replace(/<([a-zA-Z]+)\b[^>]*?\sdata-fact="([^"]*)"[^>]*>([^<]*)<\/\1>/g, (m, tag, id, inner) => {
    const shown = decode(inner).trim();
    if (!(id in F)) problems.push(`index.html shows a data-fact element for "${id}", which is not in facts.json`);
    else if (shown !== F[id]) problems.push(`index.html shows "${shown}" for fact ${id}; facts.json says "${F[id]}"`);
    return " ";
  });
  return body.split(/<[^>]*>/).map((t) => decode(t)).filter((t) => t.trim());
}
export function runChecks(build) {
  const problems = [], counted = { facts: 0, story_strings: 0, page_text_nodes: 0 };
  let facts = [];
  try { facts = loadFacts(build).facts; } catch (e) { problems.push("facts.json: " + e.message); }
  let root = null;
  try { root = rootOf(build); } catch (e) { problems.push(e.message); }
  if (root) for (const f of facts) { counted.facts++; const r = checkFact(root, f); if (!r.ok) problems.push("source changed: " + r.why); }
  const F = Object.fromEntries(facts.map((f) => [f.id, f.display != null ? String(f.display) : String(f.value)]));
  let ui = [];
  if (!existsSync(join(build, "story.json"))) problems.push("story.json is missing");
  else {
    const story = JSON.parse(readFileSync(join(build, "story.json"), "utf8"));
    ui = Array.isArray(story.ui_numbers) ? story.ui_numbers.filter((u) => typeof u === "string") : [];
    if (ui.length > 20) problems.push(`ui_numbers has ${ui.length} entries (at most 20)`);
    for (const [path, s] of storyStrings(story)) {
      counted.story_strings++;
      for (const m of s.matchAll(PH)) if (!(m[1] in F)) problems.push(`story.json ${path}: {{${m[1]}}} is not in facts.json`);
      const bad = strayDigits(s, ui);
      if (bad.length) problems.push(`story.json ${path}: "${bad[0]}" is not a fact (text: "${s.slice(0, 80)}")`);
    }
  }
  if (!existsSync(join(build, "index.html"))) problems.push("index.html is missing: run node build.mjs");
  else {
    for (const t of visibleText(readFileSync(join(build, "index.html"), "utf8"), F, problems)) {
      counted.page_text_nodes++;
      const bad = strayDigits(t, ui);
      if (bad.length) problems.push(`index.html shows "${bad[0]}" outside a fact (text: "${t.trim().slice(0, 80)}")`);
    }
  }
  return { problems, counted };
}
function main(argv) {
  if (+process.versions.node.split(".")[0] < 18) { console.error("Node 18 or newer is needed."); process.exit(2); }
  if (!argv[0]) { console.error("usage: node check_numbers.mjs <build folder>"); process.exit(2); }
  const build = resolve(argv[0]);
  if (!existsSync(join(build, "build.json"))) { console.error("not a build folder (no build.json): " + build); process.exit(2); }
  const { problems, counted } = runChecks(build);
  const out = { id: "numbers", result: problems.length ? "fail" : "pass", first_failed: problems[0] || null, failures: problems.slice(0, 50), failures_total: problems.length, counted, checked_at: localIso() };
  mkdirSync(join(build, "checks"), { recursive: true });
  writeFileSync(join(build, "checks", "numbers.json"), JSON.stringify(out, null, 2) + "\n");
  for (const p of problems.slice(0, 20)) console.log("FAIL " + p);
  console.log(`numbers: ${out.result} (${counted.facts} facts re-read, ${counted.story_strings} story strings, ${counted.page_text_nodes} page text pieces${problems.length ? `, ${problems.length} problem(s)` : ""})`);
  const r = spawnSync(process.execPath, [join(HERE, "new_build.mjs"), "attempt", build, "numbers"], { encoding: "utf8" });
  const tail = (r.stdout || "").split("\n").filter((l) => /^(BREAKER|STOP)/.test(l));
  for (const l of tail) console.log(l);
  if (r.status !== 0) console.log("attempt not counted: " + (r.stderr || "").trim());
  process.exit(problems.length ? 1 : 0);
}
const isMain = () => { try { return realpathSync(process.argv[1]).toLowerCase() === realpathSync(fileURLToPath(import.meta.url)).toLowerCase(); } catch (e) { return false; } };
if (isMain()) main(process.argv.slice(2));
