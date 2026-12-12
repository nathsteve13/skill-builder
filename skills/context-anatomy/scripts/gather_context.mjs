#!/usr/bin/env node
// context-anatomy: gather_context.mjs. Reads one system's folder (files only: it never connects to a database or a
// service) and writes context.json (a fixed schema, checked in code before it is written) and coverage.md (what was
// searched, found and not found). It discovers any layout: docs, skill definitions, agent definitions (name, model,
// tools from frontmatter), scripts with their functions and the files that call them, config (package.json,
// pyproject, *.toml, compose files: services, images, ports; .env files are never read), data stores named in config
// and code, run/output folders with small record samples (files over 5 MB are listed, not read), and candidate
// cases. It follows symlinks and Windows junctions. It ranks everything against the part's words, deterministically.
//
//   node gather_context.mjs <root> "<the part, in the user's words>" [--out <build folder>] [--max-files 60000]
//
// Exit 0: written (the part may be "not found": see context.json part.found). Exit 1: failed. Exit 2: bad input.
// With --out pointing at a build folder, it then runs `new_build.mjs stage <build> context` (or `error gather-failed`).
import { appendFileSync, existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const HERE = dirname(fileURLToPath(import.meta.url));
const MB = 1024 * 1024, SAMPLE_MAX = 5 * MB, READ_MAX = 1 * MB, READ_BUDGET = 300 * MB, MAX_DEPTH = 16;
const SKIP_DIRS = new Set(["node_modules", ".git", ".hg", ".svn", "__pycache__", ".venv", "venv", ".mypy_cache", ".pytest_cache", ".ruff_cache", ".tox", ".next", ".nuxt", ".cache", ".idea", ".gradle", "site-packages", "bower_components", ".terraform", ".DS_Store"]);
const SCRIPT_EXT = new Set([".py", ".js", ".mjs", ".cjs", ".ts", ".sh", ".bash", ".zsh", ".ps1", ".psm1", ".bat", ".cmd", ".rb", ".go", ".rs", ".java", ".kt", ".php", ".pl", ".r", ".jl", ".lua", ".scala", ".cs"]);
const DATA_EXT = new Set([".csv", ".tsv", ".jsonl", ".ndjson", ".json", ".log", ".parquet", ".npy", ".npz", ".pkl", ".feather", ".arrow", ".xlsx"]);
const STORE_EXT = new Set([".sqlite", ".sqlite3", ".db", ".duckdb", ".mdb", ".lmdb"]);
const DOC_EXT = new Set([".md", ".markdown", ".rst", ".adoc"]);
const CONFIG_NAMES = /^(package\.json|pyproject\.toml|setup\.cfg|setup\.py|requirements[\w.-]*\.txt|Pipfile|Cargo\.toml|go\.mod|Makefile|Dockerfile[\w.-]*|(docker-)?compose[\w.-]*\.ya?ml|tsconfig[\w.-]*\.json|[\w.-]*\.config\.(js|mjs|cjs|json)|\.?[\w-]*rc\.json|settings[\w.-]*\.json|[\w.-]*\.toml|[\w.-]*\.ini)$/i;
const SECRET_FILE = /^(\.env(\..*)?|.*\.pem|.*\.key|id_rsa.*|.*credentials.*\.json|.*secret.*|\.netrc|\.npmrc|\.pypirc)$/i;
const RUN_ROOT = /^(runs?|outputs?|results?|logs?|reports?|artifacts?|experiments?|predictions?|proposals?|measurements?|checkpoints?|evals?|sessions?|ledgers?|data)$/i;
const STORE_IMAGES = /(neo4j|postgres|postgis|timescale|mysql|mariadb|mongo|redis|valkey|chroma|qdrant|weaviate|milvus|elasticsearch|opensearch|clickhouse|cassandra|couchdb|influxdb|minio|kafka|rabbitmq|nats|memcached|sqlserver|mssql|oracle|cockroach|arangodb|dgraph|pinecone|vespa)/i;
const STOP = new Set("the a an my our your of to how and or for in on with it its is are be make makes making show me step steps by so i can understand works work working this that what when why who from into as at do does part process visualization visualize visualise picture page".split(" "));

// ------------------------------------------------------------------ small helpers
const pad = (n) => String(n).padStart(2, "0");
function localIso(d = new Date()) {
  const o = -d.getTimezoneOffset(), s = o >= 0 ? "+" : "-", a = Math.abs(o);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${s}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}
const posix = (p) => p.split(sep).join("/");
const byScore = (a, b) => b.score - a.score || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
const cut = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
let readUsed = 0;
function readText(abs, size) {
  if (size > READ_MAX || readUsed + size > READ_BUDGET) return null;
  try { const b = readFileSync(abs); readUsed += b.length; if (b.subarray(0, 4096).includes(0)) return null; return b.toString("utf8"); } catch (e) { return null; }
}
function frontmatter(text) {
  if (!text || !/^﻿?---\r?\n/.test(text)) return null;
  const lines = text.replace(/^﻿/, "").split(/\r?\n/), out = {};
  let i = 1, key = null;
  for (; i < lines.length && lines[i].trim() !== "---"; i++) {
    const l = lines[i], m = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(l);
    if (m) { key = m[1]; out[key] = m[2].replace(/^["']|["']$/g, ""); if (/^[>|][+-]?$/.test(m[2].trim())) out[key] = ""; }
    else if (key && /^\s+\S/.test(l)) out[key] = (out[key] ? out[key] + " " : "") + l.trim().replace(/^-\s*/, "");
  }
  if (i >= lines.length) return null;
  for (const k of Object.keys(out)) out[k] = cut(out[k].trim(), 400);
  return out;
}
const stem = (w) => (w.length > 5 ? w.replace(/(ings|ing|ers|er|ed|es|s)$/, "") : w);

// ------------------------------------------------------------------ inputs
function parseArgs(argv) {
  const pos = [], o = { out: null, maxFiles: 60000 };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") o.out = argv[++i];
    else if (argv[i] === "--max-files") o.maxFiles = Number(argv[++i]);
    else pos.push(argv[i]);
  }
  return { root: pos[0], words: pos[1], ...o };
}
function termsOf(words) {
  const raw = String(words).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w));
  const terms = [...new Set(raw)];
  const stems = [...new Set(terms.map(stem).filter((s) => s.length >= 2))];
  const phrases = terms.length >= 2 ? [terms.join("-"), terms.join("_"), terms.join(" "), terms.join("")] : [];
  return { terms, stems, phrases };
}

// ------------------------------------------------------------------ the walk: logical paths under root, links followed
function walk(root, maxFiles) {
  const files = [], links = [], skipped = {}, unreadable = [], visited = new Set();
  let dirs = 0, capped = false;
  const go = (abs, rel, depth) => {
    let real; try { real = realpathSync(abs); } catch (e) { unreadable.push({ path: rel || ".", reason: e.code || e.message }); return; }
    if (visited.has(real.toLowerCase())) return;
    visited.add(real.toLowerCase()); dirs++;
    let names; try { names = readdirSync(abs).sort(); } catch (e) { unreadable.push({ path: rel || ".", reason: e.code || e.message }); return; }
    for (const name of names) {
      if (files.length >= maxFiles) { capped = true; return; }
      const a = join(abs, name), r = rel ? rel + "/" + name : name;
      let st; try { st = lstatSync(a); } catch (e) { unreadable.push({ path: r, reason: e.code || e.message }); continue; }
      let isLink = st.isSymbolicLink();
      if (isLink) {
        let target = null; try { target = readlinkSync(a); } catch (e) { /* unreadable link */ }
        try { st = statSync(a); } catch (e) { links.push({ path: r, target: target ? posix(target) : null, kind: "link", broken: true }); continue; }
        links.push({ path: r, target: target ? posix(target) : null, kind: st.isDirectory() ? "dir-link" : "file-link", broken: false });
      }
      if (st.isDirectory()) {
        if (SKIP_DIRS.has(name)) { skipped[name] = (skipped[name] || 0) + 1; continue; }
        // A build folder of this skill is output, not the system: never read it as context or offer it as a case.
        if (existsSync(join(a, "build.json")) && existsSync(join(a, "runtime", "story.js"))) { skipped["(context-anatomy build)"] = (skipped["(context-anatomy build)"] || 0) + 1; continue; }
        if (depth >= MAX_DEPTH) { skipped["(deeper than " + MAX_DEPTH + ")"] = (skipped["(deeper than " + MAX_DEPTH + ")"] || 0) + 1; continue; }
        go(a, r, depth + 1);
      } else if (st.isFile()) files.push({ path: r, abs: a, size: st.size, mtime: Math.round(st.mtimeMs), ext: extname(name).toLowerCase(), name, linked: isLink });
    }
  };
  go(root, "", 0);
  return { files, links, skipped, unreadable, dirs, capped };
}

// ------------------------------------------------------------------ samples of data files
function splitCsv(line, d) {
  const out = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === d) { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur); return out;
}
function sample(f) {
  if (f.size > SAMPLE_MAX) return { skipped: `over 5 MB (${(f.size / MB).toFixed(1)} MB): listed, not read` };
  if ([".parquet", ".npy", ".npz", ".pkl", ".feather", ".arrow", ".xlsx"].includes(f.ext)) return { skipped: "binary format: listed, not read" };
  let t; try { t = readFileSync(f.abs, "utf8"); } catch (e) { return { skipped: "unreadable: " + (e.code || e.message) }; }
  try {
    if (f.ext === ".csv" || f.ext === ".tsv") {
      const lines = t.split(/\r?\n/).filter((l) => l.length), d = f.ext === ".tsv" ? "\t" : ",";
      const header = lines.length ? splitCsv(lines[0], d) : [];
      return { kind: "table", columns: header.slice(0, 60), rows: lines.length - 1, first_rows: lines.slice(1, 4).map((l) => splitCsv(l, d).slice(0, 60).map((v) => cut(v, 60))) };
    }
    if (f.ext === ".jsonl" || f.ext === ".ndjson") {
      const lines = t.split(/\r?\n/).filter((l) => l.trim());
      let first = null; try { first = JSON.parse(lines[0] || "null"); } catch (e) { /* not json */ }
      return { kind: "records", records: lines.length, keys: first && typeof first === "object" ? Object.keys(first).slice(0, 60) : [], first: first == null ? null : cut(JSON.stringify(first), 600) };
    }
    if (f.ext === ".json") {
      const j = JSON.parse(t);
      if (Array.isArray(j)) return { kind: "array", length: j.length, item_keys: j[0] && typeof j[0] === "object" ? Object.keys(j[0]).slice(0, 60) : [] };
      if (j && typeof j === "object") return { kind: "object", keys: Object.keys(j).slice(0, 60) };
      return { kind: "value", value: cut(JSON.stringify(j), 200) };
    }
    if (f.ext === ".log") return { kind: "log", lines: t.split(/\r?\n/).length, first_lines: t.split(/\r?\n/).slice(0, 3).map((l) => cut(l, 200)) };
  } catch (e) { return { skipped: "could not parse: " + cut(e.message, 120) }; }
  return null;
}

// ------------------------------------------------------------------ config readers (never values of secrets)
function composeServices(text) {
  const services = [], lines = text.split(/\r?\n/);
  let inServices = false, cur = null, sub = null, baseIndent = -1;
  for (const raw of lines) {
    if (/^\s*#/.test(raw) || !raw.trim()) continue;
    const ind = raw.match(/^\s*/)[0].length, l = raw.trim();
    if (ind === 0) { inServices = /^services:\s*$/.test(l); cur = null; continue; }
    if (!inServices) continue;
    if (baseIndent < 0) baseIndent = ind;
    if (ind === baseIndent && /^[\w.-]+:\s*$/.test(l)) { cur = { name: l.slice(0, -1), image: null, ports: [], volumes: [], container_name: null, env_keys: [] }; services.push(cur); sub = null; continue; }
    if (!cur) continue;
    const m = /^([\w-]+):\s*(.*)$/.exec(l);
    if (m && ind > baseIndent && !l.startsWith("-")) {
      sub = m[1];
      if (sub === "image") cur.image = m[2].replace(/["']/g, "");
      if (sub === "container_name") cur.container_name = m[2].replace(/["']/g, "");
      if (sub === "ports" && m[2].startsWith("[")) cur.ports = m[2].replace(/[[\]"']/g, "").split(",").map((s) => s.trim()).filter(Boolean);
      continue;
    }
    if (l.startsWith("-") && sub === "ports") cur.ports.push(l.replace(/^-\s*/, "").replace(/["']/g, ""));
    else if (l.startsWith("-") && sub === "volumes") cur.volumes.push(cut(l.replace(/^-\s*/, "").replace(/["']/g, "").split(":")[0], 80));
    else if (sub === "environment") { const k = (/^-?\s*([A-Za-z_][\w]*)\s*[:=]/.exec(l) || [])[1]; if (k) cur.env_keys.push(k); }
  }
  return services;
}
function configOf(f, text) {
  const o = { path: f.path, kind: "config", score: 0 };
  if (/compose[\w.-]*\.ya?ml$/i.test(f.name)) { o.kind = "compose"; o.services = composeServices(text || ""); return o; }
  if (f.name === "package.json") { try { const j = JSON.parse(text); o.kind = "package.json"; o.name = j.name || null; o.scripts = j.scripts || {}; o.bin = j.bin || null; o.dependencies = Object.keys(j.dependencies || {}).slice(0, 40); } catch (e) { o.error = "unparsable"; } return o; }
  if (/^Dockerfile/i.test(f.name)) { o.kind = "dockerfile"; o.from = (text || "").split(/\r?\n/).filter((l) => /^\s*FROM\s/i.test(l)).map((l) => l.trim()).slice(0, 5); o.expose = (text || "").split(/\r?\n/).filter((l) => /^\s*EXPOSE\s/i.test(l)).map((l) => l.trim()); return o; }
  if (f.ext === ".toml") { o.kind = "toml"; o.tables = (text || "").split(/\r?\n/).filter((l) => /^\s*\[[^\]]+\]\s*$/.test(l)).map((l) => l.trim()).slice(0, 40); o.keys = (text || "").split(/\r?\n/).filter((l) => /^[A-Za-z_][\w.-]*\s*=/.test(l)).map((l) => l.split("=")[0].trim()).slice(0, 40); return o; }
  o.kind = f.ext ? f.ext.slice(1) : f.name;
  return o;
}

// ------------------------------------------------------------------ the gatherer
function gather(rootArg, words, maxFiles) {
  const root = resolve(rootArg);
  const st = statSync(root); if (!st.isDirectory()) throw Object.assign(new Error("not a folder: " + root), { code: "ENOTDIR" });
  readdirSync(root);
  const T = termsOf(words);
  if (!T.terms.length) throw Object.assign(new Error(`the part's words "${words}" have no searchable term`), { code: "NOTERMS" });
  const W = walk(root, maxFiles);
  const texts = new Map(); // path -> text (read once)
  const textOf = (f) => { if (!texts.has(f.path)) texts.set(f.path, readText(f.abs, f.size)); return texts.get(f.path); };
  const secrets = [];
  const nameScore = (p) => {
    const lp = p.toLowerCase(); let s = 0, why = [];
    for (const ph of T.phrases) if (ph.length >= 4 && lp.includes(ph.replace(/ /g, ""))) { s += 50; why.push(`path has "${ph}"`); break; }
    if (T.stems.length >= 2 && T.stems.every((x) => lp.includes(x))) { s += 30; why.push("path has every term"); }
    const base = basename(lp);
    for (const x of T.stems) { if (base.includes(x)) { s += 8; why.push(`name has "${x}"`); } else if (lp.includes(x)) s += 4; }
    return { s, why };
  };
  const contentScore = (text) => {
    if (!text) return { s: 0, phrase: 0, stems: 0, all: false };
    const lt = text.toLowerCase(); let phrase = 0, stems = 0;
    for (const ph of T.phrases) { let i = -1; while ((i = lt.indexOf(ph, i + 1)) >= 0 && phrase < 200) phrase++; }
    const seen = new Set();
    for (const x of T.stems) { let i = -1, n = 0; while ((i = lt.indexOf(x, i + 1)) >= 0 && n < 400) n++; if (n) seen.add(x); stems += n; }
    return { s: Math.min(30, phrase * 3) + Math.min(20, stems * 0.5), phrase, stems, all: T.stems.length > 0 && seen.size === T.stems.length };
  };
  const scored = (f, text, extra = {}) => {
    const n = nameScore(f.path), c = contentScore(text);
    const strong = n.s >= 30, medium = c.phrase >= 2 || (c.all && c.stems >= 6);
    return { score: Math.round((n.s + c.s) * 10) / 10, why: [...n.why, ...(c.phrase ? [`text names the part ${c.phrase}x`] : []), ...(c.stems ? [`terms in text ${c.stems}x`] : [])].slice(0, 4), hit: strong ? "strong" : medium ? "medium" : null, ...extra };
  };

  const docs = [], skills = [], agents = [], scripts = [], configs = [], dataFiles = [], storeFiles = [];
  for (const f of W.files) {
    if (SECRET_FILE.test(f.name)) { secrets.push(f.path); continue; }
    if (f.name === "SKILL.md") {
      const t = textOf(f), fm = frontmatter(t) || {};
      skills.push({ path: f.path, dir: posix(dirname(f.path)), name: fm.name || basename(dirname(f.abs)), description: fm.description || null, ...scored(f, t) });
      continue;
    }
    if (DOC_EXT.has(f.ext)) {
      const t = textOf(f), fm = frontmatter(t);
      if (fm && fm.name && (fm.model || fm.tools) && f.ext === ".md") {
        agents.push({ path: f.path, name: fm.name, model: fm.model || null, tools: fm.tools || null, description: fm.description || null, ...scored(f, t) });
        continue;
      }
      const heads = (t || "").split(/\r?\n/).filter((l) => /^#{1,3}\s/.test(l)).map((l) => cut(l.trim(), 100));
      docs.push({ path: f.path, title: heads[0] ? heads[0].replace(/^#+\s*/, "") : f.name, headings: heads.slice(0, 30), size: f.size, read: t != null, ...scored(f, t) });
      continue;
    }
    if (SCRIPT_EXT.has(f.ext)) { scripts.push({ f }); continue; }
    if (CONFIG_NAMES.test(f.name) && !(f.ext === ".json" && !/^(package|tsconfig|settings|composer)/i.test(f.name) && !/rc\.json$|\.config\.json$/i.test(f.name))) {
      const t = textOf(f); configs.push({ ...configOf(f, t), ...scored(f, t) }); continue;
    }
    if (STORE_EXT.has(f.ext) || /chroma\.sqlite3$/i.test(f.name)) { storeFiles.push(f); continue; }
    if (DATA_EXT.has(f.ext)) dataFiles.push(f);
  }

  // scripts: functions, callers (who names the file), and services named in code (scheme and host only)
  const byBase = new Map(), byStem = new Map();
  for (const s of scripts) {
    const b = s.f.name.toLowerCase(), st2 = b.replace(/\.[^.]+$/, "");
    if (!byBase.has(b)) byBase.set(b, []); byBase.get(b).push(s);
    if (st2.length >= 4 && !["main", "index", "utils", "util", "test", "tests", "setup", "__init__", "config", "common", "helpers"].includes(st2)) { if (!byStem.has(st2)) byStem.set(st2, []); byStem.get(st2).push(s); }
    s.callers = []; s.defs = []; s.text = textOf(s.f);
  }
  const DEF = {
    py: /^\s*(?:async\s+)?def\s+(\w+)|^\s*class\s+(\w+)/,
    js: /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*(\w+)|^\s*(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)\s*=>|function\b|\w+\s*=>)|^\s*(?:export\s+)?class\s+(\w+)/,
    sh: /^\s*(?:function\s+)?([\w-]+)\s*\(\)\s*\{/, ps1: /^\s*function\s+([\w-]+)/i, go: /^func\s+(?:\([^)]*\)\s*)?(\w+)/, rb: /^\s*def\s+([\w.?!]+)|^\s*class\s+(\w+)/,
  };
  const langOf = (e) => ({ ".py": "py", ".js": "js", ".mjs": "js", ".cjs": "js", ".ts": "js", ".sh": "sh", ".bash": "sh", ".zsh": "sh", ".ps1": "ps1", ".psm1": "ps1", ".go": "go", ".rb": "rb" })[e] || null;
  const services = new Map();
  const URL_RE = /\b(bolt|neo4j|neo4j\+s|postgres|postgresql|mysql|mariadb|mongodb|mongodb\+srv|redis|rediss|amqp|kafka|http|https|grpc|sqlite|clickhouse|nats)(?::\/\/)(?:[^@\s/'"]+@)?([A-Za-z0-9_.-]+(?::\d+)?)/g;
  const IMPORT_RE = /^\s*(?:from\s+[\w.]+\s+import|import\s+[\w.]+|.*\brequire\s*\(|.*\bimport\s.*\bfrom\s|.*\bimport\s*\()/;
  const scan = (path, text) => {
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; if (l.length > 2000) continue;
      for (const tok of l.match(/[A-Za-z0-9_.\-/\\]+/g) || []) {
        const last = tok.split(/[\\/]/).pop().toLowerCase();
        const hit = byBase.get(last);
        if (hit) for (const s of hit) if (s.f.path !== path && s.callers.length < 25 && !s.callers.some((c) => c.path === path && c.line === i + 1)) s.callers.push({ path, line: i + 1, text: cut(l.trim(), 140) });
      }
      if (IMPORT_RE.test(l)) for (const tok of l.match(/[A-Za-z0-9_]+/g) || []) { const hit = byStem.get(tok.toLowerCase()); if (hit) for (const s of hit) if (s.f.path !== path && s.callers.length < 25 && !s.callers.some((c) => c.path === path && c.line === i + 1)) s.callers.push({ path, line: i + 1, text: cut(l.trim(), 140) }); }
      if (/:\/\//.test(l)) { let m; URL_RE.lastIndex = 0; while ((m = URL_RE.exec(l))) { const scheme = m[1].toLowerCase(); if ((scheme === "http" || scheme === "https") && !/^(localhost|127\.0\.0\.1|0\.0\.0\.0|host\.docker\.internal)(:\d+)?$/.test(m[2])) continue; const key = scheme + "://" + m[2]; if (!services.has(key)) services.set(key, { url: key, scheme, host: m[2], named_in: [] }); const sv = services.get(key); if (sv.named_in.length < 10) sv.named_in.push({ path, line: i + 1 }); } }
    }
  };
  for (const s of scripts) if (s.text) {
    const lang = langOf(s.f.ext);
    if (lang) { const lines = s.text.split(/\r?\n/); for (let i = 0; i < lines.length && s.defs.length < 300; i++) { const m = DEF[lang].exec(lines[i]); if (m) { const name = m.slice(1).find(Boolean); if (name) s.defs.push({ name, line: i + 1 }); } } }
    scan(s.f.path, s.text);
  }
  for (const list of [docs, skills, agents, configs]) for (const d of list) { const t = texts.get(d.path); if (t) scan(d.path, t); }

  // who names each agent and skill (an orchestrator spawns by name)
  const mentions = (name, self) => {
    const out = []; if (!name || name.length < 3) return out;
    const re = new RegExp(`(^|[^A-Za-z0-9_-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z0-9_-]|$)`);
    for (const [p, t] of texts) { if (!t || p === self || out.length >= 15 || !t.includes(name)) continue; const lines = t.split(/\r?\n/); for (let i = 0; i < lines.length; i++) if (re.test(lines[i])) { out.push({ path: p, line: i + 1, text: cut(lines[i].trim(), 140) }); break; } }
    return out;
  };
  for (const a of agents) a.named_by = mentions(a.name, a.path);
  for (const s of skills) s.named_by = mentions(s.name, s.path);

  const scriptOut = scripts.map((s) => ({ path: s.f.path, lang: (s.f.ext || "").slice(1), lines: s.text ? s.text.split(/\r?\n/).length : null, read: s.text != null, defs: s.defs, called_by: s.callers, ...scored(s.f, s.text) }));
  scriptOut.sort(byScore);
  scriptOut.forEach((s, i) => { if (i >= 300) { s.defs_count = s.defs.length; delete s.defs; } });

  // stores: compose images, store files, services named in code. Never connected.
  const stores = [];
  for (const c of configs.filter((x) => x.kind === "compose")) for (const sv of c.services || []) if (STORE_IMAGES.test(sv.image || "") || STORE_IMAGES.test(sv.name)) stores.push({ name: sv.name, kind: ((sv.image || sv.name).match(STORE_IMAGES) || [""])[0].toLowerCase(), from: c.path, image: sv.image, ports: sv.ports, container_name: sv.container_name, connected: false });
  for (const f of storeFiles) stores.push({ name: f.name, kind: f.ext.slice(1) || "file", from: f.path, image: null, ports: [], size: f.size, connected: false });
  for (const sv of [...services.values()].sort((a, b) => (a.url < b.url ? -1 : 1))) if (!/^https?$/.test(sv.scheme)) stores.push({ name: sv.url, kind: sv.scheme, from: sv.named_in[0].path, named_in: sv.named_in, image: null, ports: [], connected: false });

  // runs: folders that hold data files; each with its files and small samples
  const runDirs = new Map();
  for (const f of dataFiles) { const d = posix(dirname(f.path)); if (!runDirs.has(d)) runDirs.set(d, []); runDirs.get(d).push(f); }
  const runs = [...runDirs.entries()].map(([dir, fs]) => {
    const parts = dir.split("/"), underRoot = parts.some((p) => RUN_ROOT.test(p)), n = nameScore(dir + "/");
    const newest = Math.max(...fs.map((f) => f.mtime));
    return { dir, files: fs.length, under_run_folder: underRoot, newest: new Date(newest).toISOString().slice(0, 10), score: n.s + (underRoot ? 5 : 0), why: n.why, _fs: fs, _t: newest };
  }).sort((a, b) => b.score - a.score || b._t - a._t || (a.dir < b.dir ? -1 : 1));
  const RUN_CAP = 60;
  runs.forEach((r, i) => {
    const fs = r._fs.slice().sort((a, b) => (a.path < b.path ? -1 : 1));
    r.items = fs.slice(0, 40).map((f) => ({ path: f.path, size: f.size, sample: i < RUN_CAP ? sample(f) : null }));
    if (fs.length > 40) r.more = fs.length - 40;
  });
  // cases: each run folder, plus the first records of id-keyed tables and record files
  const cases = [];
  for (const r of runs.slice(0, RUN_CAP)) {
    cases.push({ id: basename(r.dir) || r.dir, kind: "run", path: r.dir, label: `${r.files} data file(s), newest ${r.newest}`, score: r.score, _t: r._t });
    for (const it of r.items) {
      const s = it.sample; if (!s) continue;
      if (s.kind === "table" && s.columns.length) {
        const col = s.columns.find((c) => /^(id|.*_id|case|case_id|run|run_id|key|uuid|name)$/i.test(c.trim())) || null;
        if (col) { const ci = s.columns.indexOf(col); for (const row of s.first_rows.slice(0, 3)) if (row[ci]) cases.push({ id: row[ci], kind: "record", path: it.path, locator: `csv:${col}=${row[ci]}:<column>`, label: `row of ${basename(it.path)} (${s.rows} rows)`, score: r.score, _t: r._t }); }
      }
      if (s.kind === "records" && s.keys.includes("id") && s.first) { try { const first = JSON.parse(s.first.replace(/…$/, "")); cases.push({ id: String(first.id), kind: "record", path: it.path, locator: "json:/0/id", label: `first record of ${basename(it.path)} (${s.records} records)`, score: r.score, _t: r._t }); } catch (e) { /* cut short */ } }
    }
  }
  cases.sort((a, b) => b.score - a.score || b._t - a._t || (a.path < b.path ? -1 : 1));

  // the named part: found when a name or path carries it, or a text names it clearly
  const all = [
    ...skills.map((x) => ({ cls: "skill", ...x })), ...agents.map((x) => ({ cls: "agent", ...x })), ...scriptOut.map((x) => ({ cls: "script", ...x })),
    ...docs.map((x) => ({ cls: "doc", ...x })), ...configs.map((x) => ({ cls: "config", ...x })), ...runs.map((r) => ({ cls: "run", path: r.dir, score: r.score, why: r.why, hit: r.score >= 30 ? "strong" : null })),
  ].sort(byScore);
  const hits = all.filter((x) => x.hit);
  // look-alike files (same folder, same name once digits are masked, e.g. P76.packet.md, P1236.packet.md) take one slot
  const famOf = (p) => p.replace(/[^/]*$/, (n) => n.replace(/[0-9]+/g, "#"));
  const fam = new Map();
  for (const x of all.filter((y) => y.score > 0)) { const k = famOf(x.path); if (fam.has(k)) fam.get(k).similar += 1; else fam.set(k, { x, similar: 0 }); }
  const read_next = [...fam.values()].slice(0, 25).map(({ x, similar }) => ({ class: x.cls, path: x.path, score: x.score, why: x.why, ...(similar ? { similar } : {}) }));
  // one hop: scripts that the top files name (a loader called by a key script is part of the path even when its own text
  // never uses the part's words)
  const topPaths = new Set(read_next.slice(0, 15).map((r) => r.path));
  const read_next_hop = scriptOut.filter((x) => !topPaths.has(x.path)).map((x) => ({ x, c: x.called_by.find((c) => topPaths.has(c.path)) }))
    .filter((h) => h.c).slice(0, 20).map((h) => ({ class: "script", path: h.x.path, called_from: `${h.c.path}:${h.c.line}` }));

  for (const r of runs) { delete r._fs; delete r._t; }
  const ctx = {
    schema: "context-anatomy/context@1",
    generated_at: localIso(),
    root: posix(root),
    part: { words: String(words), terms: T.terms, stems: T.stems, found: hits.length > 0, matched: hits.slice(0, 15).map((x) => ({ class: x.cls, path: x.path, hit: x.hit, score: x.score, why: x.why })) },
    counts: { files: W.files.length, folders: W.dirs, links: W.links.length, docs: docs.length, skills: skills.length, agents: agents.length, scripts: scriptOut.length, configs: configs.length, stores: stores.length, run_folders: runs.length, data_files: dataFiles.length, cases: cases.length },
    read_next,
    read_next_hop,
    skills: skills.sort(byScore), agents: agents.sort(byScore), scripts: scriptOut, docs: docs.sort(byScore).slice(0, 400), configs: configs.sort(byScore),
    stores, runs: runs.slice(0, 200), cases: cases.slice(0, 40).map(({ _t, ...c }) => c),
    links: W.links, skipped: { folders: W.skipped, secret_files_not_read: secrets.slice(0, 50), unreadable: W.unreadable.slice(0, 50), file_cap_hit: W.capped, read_budget_used_mb: Math.round(readUsed / MB) },
  };
  return ctx;
}

// ------------------------------------------------------------------ the fixed schema, checked before anything is written
export function validateContext(c) {
  const e = [], arr = (k) => Array.isArray(c[k]) || e.push(`${k} must be an array`), str = (v, k) => typeof v === "string" || e.push(`${k} must be a string`);
  if (c.schema !== "context-anatomy/context@1") e.push("schema");
  str(c.generated_at, "generated_at"); str(c.root, "root");
  if (!c.part || typeof c.part.found !== "boolean" || !Array.isArray(c.part.terms) || typeof c.part.words !== "string") e.push("part {words, terms, found}");
  for (const k of ["read_next", "skills", "agents", "scripts", "docs", "configs", "stores", "runs", "cases", "links"]) arr(k);
  if (!c.counts || typeof c.counts.files !== "number") e.push("counts");
  for (const a of c.agents || []) { str(a.path, "agents[].path"); str(a.name, "agents[].name"); if (!("model" in a) || !("tools" in a) || !Array.isArray(a.named_by)) e.push("agents[] needs model, tools, named_by"); }
  for (const s of c.scripts || []) { str(s.path, "scripts[].path"); if (!Array.isArray(s.called_by)) e.push("scripts[].called_by"); }
  for (const x of c.cases || []) { str(x.id, "cases[].id"); str(x.path, "cases[].path"); if (!["run", "record"].includes(x.kind)) e.push("cases[].kind run|record"); }
  for (const s of c.stores || []) if (s.connected !== false) e.push("stores are never connected");
  return e;
}

function coverageMd(c) {
  const L = [], n = c.counts;
  L.push(`# Coverage: ${c.part.words}`, "", `Named part: ${c.part.found ? "found" : "not found"}`, `Terms searched: ${c.part.terms.join(", ")} (stems: ${c.part.stems.join(", ")})`, `Generated: ${c.generated_at}`, "");
  L.push("## Searched", `- Root folder, read as files only. No database or service was connected.`, `- ${n.files} files in ${n.folders} folders${c.skipped.file_cap_hit ? " (FILE CAP HIT: the walk stopped early)" : ""}; ${n.links} links followed or listed.`);
  const sk = Object.entries(c.skipped.folders); if (sk.length) L.push(`- Folders skipped by name: ${sk.map(([k, v]) => `${k} (${v})`).join(", ")}.`);
  if (c.skipped.secret_files_not_read.length) L.push(`- Secret-like files listed, never read: ${c.skipped.secret_files_not_read.length} (${c.skipped.secret_files_not_read.slice(0, 5).join(", ")}).`);
  if (c.skipped.unreadable.length) L.push(`- Unreadable: ${c.skipped.unreadable.slice(0, 10).map((u) => `${u.path} (${u.reason})`).join(", ")}.`);
  for (const l of c.links.slice(0, 20)) L.push(`- Link: ${l.path} -> ${l.target}${l.broken ? " (broken)" : ""}`);
  const big = c.runs.flatMap((r) => r.items || []).filter((i) => i.sample && i.sample.skipped).slice(0, 15);
  for (const b of big) L.push(`- Not sampled: ${b.path}: ${b.sample.skipped}`);
  L.push("", "## Found", "| What | Count | Best matches for the part |", "|---|---|---|");
  const top = (list, k = "path") => list.filter((x) => x.score > 0).slice(0, 3).map((x) => `${x[k]} (${x.score})`).join("; ") || "-";
  L.push(`| Skill definitions | ${n.skills} | ${top(c.skills)} |`, `| Agent definitions | ${n.agents} | ${top(c.agents)} |`, `| Scripts | ${n.scripts} | ${top(c.scripts)} |`, `| Docs | ${n.docs} | ${top(c.docs)} |`, `| Config files | ${n.configs} | ${top(c.configs)} |`, `| Data stores (named, never connected) | ${n.stores} | ${c.stores.slice(0, 3).map((s) => `${s.name} (${s.kind})`).join("; ") || "-"} |`, `| Run/output folders | ${n.run_folders} | ${c.runs.filter((r) => r.score > 0).slice(0, 3).map((r) => r.dir).join("; ") || "-"} |`, `| Candidate cases | ${n.cases} | ${c.cases.slice(0, 3).map((x) => `${x.id} (${x.path})`).join("; ") || "-"} |`);
  L.push("", "## Not found");
  const nf = [];
  if (!n.skills) nf.push("No skill definitions (SKILL.md).");
  if (!n.agents) nf.push("No agent definitions (.md with frontmatter name plus model or tools).");
  if (!n.scripts) nf.push("No scripts.");
  if (!n.configs) nf.push("No config files (package.json, pyproject, *.toml, compose files).");
  if (!n.stores) nf.push("No data store named in compose files, store files or code.");
  if (!n.run_folders) nf.push("No run or output folder with data files.");
  if (!n.cases) nf.push("No candidate case: a build can only follow the code path (fallback).");
  if (!c.part.found) nf.push(`The named part "${c.part.words}": not found. No file name, path or text carries its terms clearly.`);
  L.push(...(nf.length ? nf.map((x) => "- " + x) : ["- Nothing in the searched classes is empty."]));
  L.push("", "## Where the part matched");
  L.push(...(c.part.matched.length ? c.part.matched.map((m) => `- ${m.class}: ${m.path} (${m.hit}, score ${m.score}; ${m.why.join(", ")})`) : ["- Nowhere."]));
  L.push("", "## Read next", ...c.read_next.slice(0, 15).map((r) => `- ${r.class}: ${r.path} (${r.score})${r.similar ? ` (+${r.similar} similar files in the same folder)` : ""}`));
  L.push("", "## Read next, one hop (scripts the files above call)", ...((c.read_next_hop || []).length ? c.read_next_hop.map((r) => `- ${r.path} (called from ${r.called_from})`) : ["- None."]));
  return L.join("\n") + "\n";
}

function main() {
  const a = parseArgs(process.argv.slice(2));
  if (+process.versions.node.split(".")[0] < 18) { console.error("Node 18 or newer is needed."); process.exit(2); }
  if (!a.root || !a.words) { console.error('usage: node gather_context.mjs <root> "<the part, in the user\'s words>" [--out <build folder>]'); process.exit(2); }
  const out = a.out ? resolve(a.out) : null, isBuild = out && existsSync(join(out, "build.json"));
  const nb = (...args) => spawnSync(process.execPath, [join(HERE, "new_build.mjs"), ...args], { encoding: "utf8" });
  const logLine = (result) => { if (isBuild) { let stage = "started"; try { stage = JSON.parse(readFileSync(join(out, "build.json"), "utf8")).stage; } catch (e) { /* keep */ } appendFileSync(join(out, "LOG.md"), `${localIso()} | ${stage} | gather_context.mjs "${String(a.words).replace(/[|\n]/g, " ")}" | ${result}\n`); } };
  let c;
  try {
    c = gather(a.root, a.words, a.maxFiles);
    const err = validateContext(c);
    if (err.length) throw new Error("context.json failed its schema: " + err.join("; "));
  } catch (e) {
    console.error(`gather failed: ${e.code ? e.code + ": " : ""}${e.message}`);
    logLine("fail " + (e.code || "") + " " + e.message);
    if (isBuild) nb("error", out, "gather-failed");
    process.exit(e.code === "NOTERMS" || e.code === "ENOENT" || e.code === "ENOTDIR" || e.code === "EACCES" ? 2 : 1);
  }
  const target = out || process.cwd();
  writeFileSync(join(target, "context.json"), JSON.stringify(c, null, 1) + "\n");
  writeFileSync(join(target, "coverage.md"), coverageMd(c));
  const n = c.counts;
  console.log(`context: ${n.files} files, ${n.skills} skills, ${n.agents} agents, ${n.scripts} scripts, ${n.configs} configs, ${n.stores} stores, ${n.run_folders} run folders, ${n.cases} cases, ${n.links} links`);
  console.log(`named part "${a.words}": ${c.part.found ? "found" : "NOT FOUND"}${c.part.matched[0] ? " (best: " + c.part.matched[0].path + ")" : ""}`);
  console.log(`wrote ${join(target, "context.json")} and coverage.md`);
  logLine(`ok ${n.files} files; part ${c.part.found ? "found" : "not found"}`);
  if (isBuild) { const r = nb("stage", out, "context"); process.stdout.write(r.stdout); process.stderr.write(r.stderr); if (r.status !== 0) process.exit(1); }
}
const isMain = () => { try { return realpathSync(process.argv[1]).toLowerCase() === realpathSync(fileURLToPath(import.meta.url)).toLowerCase(); } catch (e) { return false; } };
if (isMain()) main();
