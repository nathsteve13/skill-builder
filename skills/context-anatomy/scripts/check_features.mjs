#!/usr/bin/env node
// context-anatomy: check_features.mjs <build folder>. Opens index.html in headless Chrome through the vendored
// drive.mjs and checks every feature by id; takes shots/<viewport>-s<step>.png for every step at 1366x768, 1920x1080
// and 390x844. Two ids need no browser (no-secrets, cdn-pinned). breakdowns-open is n/a only when plan.md says
// "Break-down views: none". Writes checks/features.json, then counts the run with `new_build.mjs attempt <build> features`.
// No Chromium (or CHROME_PATH names nothing): every id is written not-run, exit 3.
// Exit 0 every id pass (or allowed n/a), 1 a fail, 2 usage error, 3 no browser.
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const DRIVE = join(HERE, "vendor", "drive.mjs");
export const IDS = ["story-bar", "ticks-equal-steps", "scrub-follows-timeline", "play-auto-pauses", "sidebar-every-step", "mini-picture-every-step", "where-to-check-every-step", "zoom", "deep-link", "reduced-motion", "viewports-no-hscroll", "line-ends-zero", "console-clean", "no-secrets", "cdn-pinned", "breakdowns-open"];
const VIEWPORTS = [[1366, 768], [1920, 1080], [390, 844]];
const pad = (n) => String(n).padStart(2, "0");
function localIso(d = new Date()) {
  const o = -d.getTimezoneOffset(), s = o >= 0 ? "+" : "-", a = Math.abs(o);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${s}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

// ------------------------------------------------------------------ checks without a browser
export function scanSecrets(html, root) {
  const rules = [
    [/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/, "an email address"],
    [/[A-Za-z]:[\\/]+(Users|Documents and Settings)[\\/]+[^\\/"'<\s]+/i, "a Windows user folder path"],
    [/(^|[^A-Za-z0-9_.])\/(Users|home)\/[A-Za-z0-9._-]+/, "a user home folder path"],
    [/\bsk-[A-Za-z0-9_-]{16,}/, "an API key (sk-)"], [/\bAKIA[0-9A-Z]{16}\b/, "an AWS access key"],
    [/\bgh[pousr]_[A-Za-z0-9]{20,}/, "a GitHub token"], [/\bxox[abprs]-[A-Za-z0-9-]{10,}/, "a Slack token"],
    [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"], [/\bAIza[0-9A-Za-z_-]{35}\b/, "a Google API key"],
    [/\b(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*["']?[^\s"'<,;]{6,}/i, "a password or key value"],
    [/\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@"'<]+:[^\s@/"'<]+@/i, "a URL with a user name and password"],
  ];
  for (const [re, what] of rules) { const m = re.exec(html); if (m) return `index.html contains ${what}: "${m[0].slice(0, 12)}..."`; }
  if (root) for (const r of new Set([root, root.replace(/\\/g, "/"), root.replace(/\//g, "\\"), JSON.stringify(root).slice(1, -1)])) if (r.length > 3 && html.includes(r)) return "index.html contains the root folder's absolute path";
  return null;
}
const PINNED = /^https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/[A-Za-z0-9._-]+\/\d+\.\d+\.\d+\/[A-Za-z0-9._/-]+$/;
export function scanCdn(html) {
  const urls = [];
  const grab = (re) => { for (const m of html.matchAll(re)) urls.push(m[1]); };
  grab(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi);
  grab(/<link\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi);
  grab(/<(?:img|iframe|source|video|audio|embed)\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi);
  grab(/@import\s+(?:url\()?["']?([^"')\s;]+)/gi);
  grab(/url\(\s*["']?((?:https?:)?\/\/[^"')]+)/gi);
  grab(/\bimport\s*\(\s*["']((?:https?:)?\/\/[^"']+)["']/g);
  grab(/\bfrom\s+["']((?:https?:)?\/\/[^"']+)["']/g);
  const ext = urls.filter((u) => /^(https?:)?\/\//i.test(u));
  if (!ext.length) return "index.html loads nothing from a CDN (GSAP is missing)";
  const bad = ext.find((u) => !PINNED.test(u));
  return bad ? `not pinned to cdnjs at one exact version: ${bad}` : null;
}
function plannedBreakdowns(build) {
  const p = join(build, "plan.md");
  if (!existsSync(p)) return null;
  const m = /^Break-down views:\s*(.+)$/m.exec(readFileSync(p, "utf8"));
  if (!m) return null;
  return /^none\b/i.test(m[1].trim()) ? [] : m[1].split(/[,\s]+/).map((x) => x.replace(/[`*]/g, "")).filter(Boolean);
}

// ------------------------------------------------------------------ checks inside the page (each returns {id, ok, msg})
const wrap = (id, body) => `(async()=>{const id=${JSON.stringify(id)};const R=(ok,msg)=>({id,ok:!!ok,msg:ok?"":msg});try{${body}}catch(e){return R(false,"error: "+String(e&&e.message||e).slice(0,200))}})()`;
const PRELUDE = `(async()=>{window.__ck={sleep:(ms)=>new Promise((r)=>setTimeout(r,ms)),
  until:async(f,ms)=>{const t0=performance.now();while(performance.now()-t0<ms){if(f())return true;await new Promise((r)=>setTimeout(r,50))}return !!f()},
  vis:(el)=>{if(!el)return false;const r=el.getBoundingClientRect(),cs=getComputedStyle(el);return r.width>0&&r.height>0&&cs.display!=="none"&&cs.visibility!=="hidden"&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth},
  near:(a,b,e)=>Math.abs(a-b)<=(e||2e-3)};
  for(let i=0;i<150&&!window.__caReady;i++)await new Promise((r)=>setTimeout(r,100));return {id:"_ready",ok:!!window.__caReady,msg:window.__caReady?"":"the page did not boot (window.__caReady never set)"}})()`;
const C = {
  "story-bar": `const k=__ck,b=document.querySelectorAll("#sbar");if(b.length!==1)return R(false,"there must be exactly one Story bar, found "+b.length);
    for(const s of ["#stPrev","#stPlay","#stNext","#scrub","#stTicks","#stThru"])if(!k.vis(document.querySelector(s))&&s!=="#stThru")return R(false,s+" is not visible");
    if(document.querySelectorAll('input[type=range]:not(#side *)').length!==1)return R(false,"more than one scrubber outside the sidebar");
    if(!k.vis(b[0]))return R(false,"the Story bar is not on screen");
    if(document.querySelector("#stN").textContent.trim()!=="1 / "+CA.story.N)return R(false,"the step counter does not read 1 / N at the start");
    return R(true);`,
  "ticks-equal-steps": `const S=CA.story,T=[...document.querySelectorAll("#stTicks .stick")];if(T.length!==S.N||S.N!==CA.D.story.steps.length)return R(false,"ticks "+T.length+" vs steps "+CA.D.story.steps.length);
    const p=T.map((t)=>+getComputedStyle(t).getPropertyValue("--p"));for(let i=1;i<p.length;i++)if(!(p[i]>p[i-1]))return R(false,"tick "+(i+1)+" is not after tick "+i);
    if(!__ck.near(p[p.length-1],1,1e-3))return R(false,"the last tick is not at the end");return R(true);`,
  "scrub-follows-timeline": `const S=CA.story,sc=document.querySelector("#scrub");if(!window.gsap||!S.master)return R(false,"GSAP did not load: no master timeline");
    for(let i=0;i<S.N;i++){const l=S.master.labels["s"+(i+1)];if(l==null||!__ck.near(l,S.LAB[i]))return R(false,"the timeline has no marker s"+(i+1)+" at the step end")}
    for(const f of [0.13,0.5,0.87]){sc.value=String(Math.round(f*10000));sc.dispatchEvent(new Event("input",{bubbles:true}));const t=S.time(),want=f*S.TOTAL;
      if(Math.abs(t-want)>S.TOTAL/5000&&!S.LAB.some((x)=>__ck.near(x,t)))return R(false,"scrubber at "+f+" put the time at the wrong place");
      if(!__ck.near(S.master.time(),t))return R(false,"the timeline time does not follow the scrubber");
      const n=S.stepAt(t)+1;if(document.querySelector("#stN").textContent.trim()!==n+" / "+S.N)return R(false,"the step counter does not follow the scrubber")}
    for(let i=0;i<S.N;i++){sc.value=String(Math.round(S.LAB[i]/S.TOTAL*10000));sc.dispatchEvent(new Event("input",{bubbles:true}));if(!__ck.near(S.time(),S.LAB[i]))return R(false,"the scrubber does not land exactly on marker "+(i+1))}
    S.seek(0);return R(true);`,
  "play-auto-pauses": `const S=CA.story,k=__ck;S.pause();S.seek(0);S.setSpeed(2);document.querySelector("#stThru").checked=false;document.querySelector("#stThru").dispatchEvent(new Event("change"));
    const n=Math.min(2,S.N);for(let i=0;i<n;i++){document.querySelector("#stPlay").click();if(!S.playing&&!CA.reduced())return R(false,"Play did not start");
      const ok=await k.until(()=>!S.playing,(S.DUR[i]/2)*1000+4000);if(!ok)return R(false,"Play did not pause by itself at marker "+(i+1));
      if(!k.near(S.time(),S.LAB[i]))return R(false,"Play paused away from marker "+(i+1));
      await k.sleep(150);if(!document.querySelector("#side").classList.contains("open"))return R(false,"the sidebar did not open at marker "+(i+1));
      if(!document.querySelector("#sideBody h2").textContent.startsWith((i+1)+" "))return R(false,"the sidebar at marker "+(i+1)+" shows another step")}
    S.setSpeed(1);return R(true);`,
  "sidebar-every-step": `const S=CA.story,want=["What happens","The technical part","In this case","Why it matters"];
    for(let i=0;i<S.N;i++){S.arrive(i);const b=document.querySelector("#sideBody"),h=[...b.querySelectorAll("h3")].map((x)=>x.textContent.trim());
      if(!document.querySelector("#side").classList.contains("open"))return R(false,"step "+(i+1)+": the sidebar is not open");
      if(want.join("|")!==h.filter((x)=>want.includes(x)).join("|"))return R(false,"step "+(i+1)+": the sections are not What happens / The technical part / In this case / Why it matters");
      for(const c of ["what","tech","incase","why"]){const p=b.querySelector("p."+c);if(!p||p.textContent.trim().length<3)return R(false,"step "+(i+1)+": section "+c+" is empty")}
      if(/\\{\\{/.test(b.textContent))return R(false,"step "+(i+1)+": a fact placeholder was not filled")}
    return R(true);`,
  "mini-picture-every-step": `const S=CA.story;for(let i=0;i<S.N;i++){S.arrive(i);const m=document.querySelector("#sideBody #mini");
      if(!m||!m.firstElementChild)return R(false,"step "+(i+1)+": no mini picture");const sv=m.querySelector("svg");
      if(!sv||sv.getBoundingClientRect().height<20)return R(false,"step "+(i+1)+": the mini picture draws nothing");
      if(!m.querySelector("button,input,[role=button]"))return R(false,"step "+(i+1)+": the mini picture has nothing to press")}
    return R(true);`,
  "where-to-check-every-step": `const S=CA.story;for(let i=0;i<S.N;i++){S.arrive(i);const c=[...document.querySelectorAll("#sideBody .chk code[data-fact]")];
      if(!c.length)return R(false,"step "+(i+1)+": no Where to check pointer");
      for(const x of c){const w=CA.D.where[x.dataset.fact];if(!w||x.textContent!==w||!/:\\d+$/.test(w))return R(false,"step "+(i+1)+": pointer "+x.dataset.fact+" is not a file:line from facts.json")}}
    return R(true);`,
  "deep-link": `const S=CA.story,n=Math.min(3,S.N);S.pause();location.hash="#story="+n;await __ck.until(()=>__ck.near(S.time(),S.LAB[n-1]),3000);
    if(!__ck.near(S.time(),S.LAB[n-1]))return R(false,"#story="+n+" did not move the story to step "+n);
    if(!document.querySelector("#sideBody h2").textContent.startsWith(n+" "))return R(false,"#story="+n+" did not open step "+n+"'s sidebar");
    S.jump(0);await __ck.sleep(700);if(!/story=1$/.test(location.hash))return R(false,"moving to a step does not update the address (#story=n)");return R(true);`,
  "deep-link-load": `const S=CA.story,n=Math.min(2,S.N);if(!__ck.near(S.time(),S.LAB[n-1]))return R(false,"opening the page at #story="+n+" did not start at step "+n);
    if(!document.querySelector("#sideBody h2")||!document.querySelector("#sideBody h2").textContent.startsWith(n+" "))return R(false,"opening at #story="+n+" did not open step "+n+"'s sidebar");return R(true);`,
  "reduced-motion": `const S=CA.story;if(!matchMedia("(prefers-reduced-motion: reduce)").matches||!CA.reduced())return R(false,"the page does not see reduced motion");
    S.jump(0);await __ck.sleep(50);const i=S.atMarker(S.time())?S.stepAt(S.time())+1:S.stepAt(S.time());document.querySelector("#stPlay").click();await __ck.sleep(60);
    if(S.playing)return R(false,"Play animates under reduced motion; it must jump to the next marker");
    if(S.N>1&&!__ck.near(S.time(),S.LAB[Math.min(S.N-1,i)]))return R(false,"Play under reduced motion did not land on the next marker");
    await __ck.sleep(300);const run=(document.getAnimations?document.getAnimations():[]).filter((a)=>a.playState==="running"&&!(a.effect&&a.effect.getComputedTiming&&a.effect.getComputedTiming().iterations===1&&a.effect.getComputedTiming().duration<=1));
    if(run.length)return R(false,run.length+" endless CSS animation(s) still run under reduced motion");return R(true);`,
  "breakdowns-open": `const B=CA.D.story.breakdowns||[],want=__WANT__;for(const id of want){const b=B.find((x)=>x.id===id);if(!b)return R(false,"planned break-down "+id+" is not in story.json");
      CA.bd.open(id);await __ck.sleep(CA.reduced()?50:900);if(document.querySelector("#bd").hidden)return R(false,"break-down "+id+" did not open");
      const ps=[...document.querySelectorAll("#bdParts .bp")];if(ps.length!==b.pieces.length)return R(false,"break-down "+id+" shows "+ps.length+" pieces, story.json has "+b.pieces.length);
      for(const p of ps){const r=p.getBoundingClientRect();if(r.width<4||r.height<4)return R(false,"break-down "+id+": a piece draws nothing")}
      ps[0].dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));await __ck.sleep(100);
      const h=document.querySelector("#sideBody h2");if(!h||!h.textContent.startsWith(b.pieces[0].name.replace(/\\{\\{[^}]+\\}\\}/g,"").slice(0,8)))return R(false,"break-down "+id+": opening a piece does not show its sidebar");
      document.querySelector("#bdRe").click();await __ck.sleep(CA.reduced()?50:900);
      document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));await __ck.sleep(100);if(!document.querySelector("#bd").hidden)return R(false,"Esc does not close break-down "+id);
      location.hash="#breakdown="+id;await __ck.sleep(CA.reduced()?100:900);if(document.querySelector("#bd").hidden)return R(false,"#breakdown="+id+" does not open it");CA.bd.close();}
    location.hash="#story=1";await __ck.sleep(300);return R(true);`,
  "zoom-before": `CA.story.jump(0);await __ck.sleep(700);CA.side.close();CA.zoom.resetZoom();await __ck.sleep(100);window.__z0={vb:document.querySelector("#stage svg").getAttribute("viewBox"),dx:CA.zoom.U.dx,dy:CA.zoom.U.dy};
    document.querySelector("#zIn").click();await __ck.sleep(450);if(!(CA.zoom.U.z>1))return R(false,"+ did not zoom in");document.querySelector("#zIn").click();await __ck.sleep(450);window.__z0.dx=CA.zoom.U.dx;window.__z0.dy=CA.zoom.U.dy;return R(true);`,
  "zoom": `const Z=CA.zoom,U=Z.U,sv=document.querySelector("#stage svg");if(!window.__z0)return R(false,"the zoom set-up did not run");
    if(U.dx===window.__z0.dx&&U.dy===window.__z0.dy)return R(false,"dragging the machine did not move it");
    const z1=U.z;document.querySelector("#zOut").click();await __ck.sleep(450);if(!(U.z<z1))return R(false,"- did not zoom out");
    const r=sv.getBoundingClientRect();sv.dispatchEvent(new WheelEvent("wheel",{deltaY:-240,ctrlKey:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,cancelable:true}));await __ck.sleep(450);
    if(!(U.z>Z.ZMIN))return R(false,"the wheel did not zoom");
    document.querySelector("#zFit").click();await __ck.sleep(450);if(Math.abs(U.z-1)>1e-6)return R(false,"Fit did not return to the whole machine");
    const p=document.querySelector("#stage [data-part]");p.dispatchEvent(new MouseEvent("click",{bubbles:true}));await __ck.sleep(100);
    if(!document.querySelector("#side").classList.contains("open"))return R(false,"a click on a part does not open its sidebar");return R(true);`,
  "hscroll": `CA.story.arrive(0);await __ck.sleep(400);const w=innerWidth,d=document.documentElement.scrollWidth,b=document.body.scrollWidth;
    if(d>w+1||b>w+1)return R(false,"the page scrolls sideways at "+w+" px wide");
    if(!__ck.vis(document.querySelector("#sbar")))return R(false,"the Story bar is off screen at "+w+" px wide");return R(true);`,
};
const ev = (id, key = id) => ["eval", wrap(id, C[key])];
function shots(build, vp, n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(["eval", `(async()=>{CA.zoom.resetZoom();CA.story.arrive(${i});await new Promise((r)=>setTimeout(r,${450}));return null})()`], ["shot", join(build, "shots", `${vp}-s${i + 1}.png`), "#app"]);
  return out;
}
function runDrive(target, actions, args) {
  const dir = join(tmpdir(), `ca-check-${process.pid}-${Date.now()}`);
  mkdirSync(dir, { recursive: true });
  const f = join(dir, "actions.json");
  writeFileSync(f, JSON.stringify(actions));
  const r = spawnSync(process.execPath, [DRIVE, target, "--actions", f, ...args], { encoding: "utf8", timeout: 15 * 60 * 1000, maxBuffer: 64 * 1024 * 1024 });
  rmSync(dir, { recursive: true, force: true });
  const outText = (r.stdout || "") + "\n" + (r.stderr || "");
  const results = [];
  for (const line of (r.stdout || "").split("\n")) if (line.startsWith("eval: ")) { try { const v = JSON.parse(line.slice(6)); if (v && v.id) results.push(v); } catch (e) { /* not ours */ } }
  const le = /line ends: (\d+) of (\d+) ends on (\d+) lines float/.exec(r.stdout || "");
  const clean = /^console: clean$/m.test(r.stdout || "");
  const consoleLines = (r.stdout || "").split("\n").filter((l) => /^(console\.(error|warning)|exception):/.test(l));
  return { status: r.status, noBrowser: /No Chrome found/.test(outText), results, lineEnds: le ? { float: +le[1], ends: +le[2], lines: +le[3] } : null, clean, consoleLines, err: (r.stderr || "").trim().split("\n")[0] || (r.error ? r.error.message : "") };
}

function main(argv) {
  if (+process.versions.node.split(".")[0] < 18) { console.error("Node 18 or newer is needed."); process.exit(2); }
  if (!argv[0]) { console.error("usage: node check_features.mjs <build folder>"); process.exit(2); }
  const build = resolve(argv[0]), page = join(build, "index.html");
  if (!existsSync(join(build, "build.json"))) { console.error("not a build folder (no build.json): " + build); process.exit(2); }
  if (!existsSync(page)) { console.error("index.html is missing: run node build.mjs"); process.exit(2); }
  const html = readFileSync(page, "utf8"), story = JSON.parse(readFileSync(join(build, "story.json"), "utf8")), N = (story.steps || []).length;
  let root = null; try { root = JSON.parse(readFileSync(join(build, "context.json"), "utf8")).root; } catch (e) { /* no context */ }
  const res = Object.fromEntries(IDS.map((id) => [id, { result: "not-run", first_failed: null }]));
  const fail = (id, msg) => { if (res[id].result !== "fail") res[id] = { result: "fail", first_failed: msg }; };
  const pass = (id) => { if (res[id].result === "not-run") res[id] = { result: "pass", first_failed: null }; };
  const put = (id, ok, msg) => (ok ? pass(id) : fail(id, msg));
  const planned = plannedBreakdowns(build);
  const url = pathToFileURL(page).href;
  mkdirSync(join(build, "shots"), { recursive: true });

  // run A: the main checks at 1366x768
  const want = planned || [];
  const A = [["eval", PRELUDE], ev("story-bar"), ev("ticks-equal-steps"), ev("scrub-follows-timeline"), ev("play-auto-pauses"), ev("sidebar-every-step"), ev("mini-picture-every-step"), ev("where-to-check-every-step"), ev("deep-link")];
  if (want.length) A.push(["eval", wrap("breakdowns-open", C["breakdowns-open"].replace("__WANT__", JSON.stringify(want)))]);
  A.push(...shots(build, "1366x768", N));
  A.push(["eval", `(async()=>{CA.story.jump(0);await new Promise((r)=>setTimeout(r,700));CA.side.close();CA.zoom.resetZoom();await new Promise((r)=>setTimeout(r,400));return null})()`], ["lines", null, "#stage"]);
  A.push(ev("zoom-before"), ["drag", "#stage svg", 0.5, 0.5, 0.62, 0.58, 12], ev("zoom"), ev("hscroll"));
  const runs = [["1366x768", url, A, ["--width", "1366", "--height", "768"]]];
  for (const [w, h] of VIEWPORTS.slice(1)) runs.push([`${w}x${h}`, url, [["eval", PRELUDE], ev("hscroll"), ...shots(build, `${w}x${h}`, N)], ["--width", String(w), "--height", String(h)]]);
  runs.push(["reduced", url + "#story=" + Math.min(2, N), [["eval", PRELUDE], ev("deep-link", "deep-link-load"), ev("reduced-motion")], ["--width", "1366", "--height", "768", "--reduced"]]);

  let noBrowser = false;
  for (const [name, target, actions, args] of runs) {
    const r = runDrive(target, actions, args);
    if (r.noBrowser) { noBrowser = true; break; }
    const ready = r.results.find((x) => x.id === "_ready");
    const expected = actions.filter((a) => a[0] === "eval").map((a) => (/const id="([^"]+)"/.exec(a[1]) || [])[1]).filter(Boolean);
    for (const x of r.results) {
      if (x.id === "_ready") continue;
      if (x.id === "zoom-before") { if (!x.ok) fail("zoom", x.msg); continue; }
      put(x.id === "hscroll" ? "viewports-no-hscroll" : x.id, x.ok, name === "1366x768" || x.id === "hscroll" ? x.msg : `${x.msg} (${name})`);
    }
    if (ready && !ready.ok) for (const id of expected) fail(id === "hscroll" ? "viewports-no-hscroll" : id === "zoom-before" ? "zoom" : id, ready.msg);
    for (const id of expected) { const key = id === "hscroll" ? "viewports-no-hscroll" : id === "zoom-before" ? "zoom" : id; if (!r.results.some((x) => x.id === id)) fail(key, `the browser run (${name}) stopped before this check: ${r.err || "exit " + r.status}`); }
    if (name === "1366x768") {
      if (!r.lineEnds) fail("line-ends-zero", `the line-ends check did not run: ${r.err || "no output"}`);
      else if (!r.lineEnds.ends) fail("line-ends-zero", "the line-ends check found no lines to check in #stage");
      else put("line-ends-zero", r.lineEnds.float === 0, `${r.lineEnds.float} of ${r.lineEnds.ends} line ends float`);
    }
    if (r.clean) pass("console-clean"); else fail("console-clean", r.consoleLines[0] ? `${r.consoleLines[0].slice(0, 200)} (${name})` : `the browser run (${name}) ended without its console report`);
  }
  if (noBrowser) for (const id of IDS) res[id] = { result: "not-run", first_failed: null };
  else {
    const sec = scanSecrets(html, root); put("no-secrets", !sec, sec);
    const cdn = scanCdn(html); put("cdn-pinned", !cdn, cdn);
    if (planned && !planned.length) res["breakdowns-open"] = { result: "n/a", first_failed: null };
    else if (!planned) fail("breakdowns-open", 'plan.md has no line "Break-down views: none" or "Break-down views: <ids>"');
    for (const id of IDS) if (res[id].result === "not-run") fail(id, "this check did not report");
  }
  const out = { results: res, steps: N, viewports: VIEWPORTS.map(([w, h]) => `${w}x${h}`), checked_at: localIso(), browser: noBrowser ? "none" : "chromium" };
  mkdirSync(join(build, "checks"), { recursive: true });
  writeFileSync(join(build, "checks", "features.json"), JSON.stringify(out, null, 2) + "\n");
  for (const id of IDS) console.log(`${res[id].result.padEnd(8)} ${id}${res[id].first_failed ? "  " + res[id].first_failed : ""}`);
  const r = spawnSync(process.execPath, [join(HERE, "new_build.mjs"), "attempt", build, "features"], { encoding: "utf8" });
  for (const l of (r.stdout || "").split("\n").filter((l) => /^(BREAKER|STOP)/.test(l))) console.log(l);
  if (r.status !== 0) console.log("attempt not counted: " + (r.stderr || "").trim());
  if (noBrowser) { console.log("No Chromium found: every feature is not-run. The page is NOT verified. Set CHROME_PATH to a Chrome or Chromium binary."); process.exit(3); }
  const failed = IDS.filter((id) => res[id].result === "fail");
  console.log(failed.length ? `features: fail (${failed.length}): ${failed.join(", ")}` : "features: pass");
  process.exit(failed.length ? 1 : 0);
}
const isMain = () => { try { return realpathSync(process.argv[1]).toLowerCase() === realpathSync(fileURLToPath(import.meta.url)).toLowerCase(); } catch (e) { return false; } };
if (isMain()) main(process.argv.slice(2));
