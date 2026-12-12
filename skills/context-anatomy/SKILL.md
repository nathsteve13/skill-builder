---
name: context-anatomy
description: Builds a playable isometric learning page that explains how a real system works (its skills, agents, scripts, data stores and runs) from that system's own files - one Story timeline the reader plays, pauses and drags, a sidebar with a small interactive picture for every step, and real numbers from one real case, each checked against its source file. Triggers when the user says "make a visualization of my <system> so I can understand it", "I don't understand my <pipeline> anymore, make it something I can play with", "show me step by step how <event> makes <process> run", "add <part> to the <existing visualization>", or invokes /context-anatomy. Do NOT use for drawing one general concept as one object with no system files behind it (anatomy does that), for data charts or dashboards, or for changing the system itself. Produces a build folder context-anatomy/<slug>/ with a standalone index.html, context.json, facts.json, plan.md, story.json, check reports, shots and build.json.
---

# context-anatomy

Turns one part of a real system into a machine on a page: parts are the system's agents, scripts and stores; one workpiece travels between them; the reader plays the Story step by step. Scripts gather the context, write the ledgers and check every feature and number, so any model builds the same page.

Depends on: Node 18+ (built-ins only), a Chrome or Chromium browser for `scripts/check_features.mjs` (or `CHROME_PATH`), GSAP 3.12.5 from cdnjs inside the page. Drawing and browser code is vendored from anatomy (MIT): see `scripts/vendor/LICENSE-anatomy`.

## Contract
| | |
|---|---|
| **Input** | (1) the system's root folder; (2) the part or process to explain, in the user's words; (3) optional: the user's own picture idea; (4) one real case (a run, record or event) to follow; (5) the reader's language level. Check (1) and (2) first. Missing: ask once; still missing after the reply: halt, write nothing. A same-named build folder exists and the user named no folder: ask once, resume it or start a new build (slug gets `-2`, `-3`...). Then create the build folder and run the gatherer. No case named, or the named case is not in context.json: list up to 5 real candidates from context.json, ask once; no choice after the reply: stop, reason `no-case`. context.json holds no case at all: offer a code-path-only build (confidence_flag `fallback`), ask once; no yes: stop, reason `no-case`. No level named: default "plain short sentences, technical term in brackets"; a named level is used as given. The user's picture idea wins over the skill's own ideas; plan.md records any concern about it. |
| **Output** | Build folder `<cwd>/context-anatomy/<slug>/`: cwd is the folder the skill started in; slug is the part's name from the user's words in kebab-case plus `-YYYYMMDD` (local start date). A request to change an existing build names that folder and resumes it. Files: build.json, LOG.md, context.json + coverage.md, facts.json, plan.md, story.json, index.html (one standalone file; everything inlined except GSAP from cdnjs at one exact version), checks/features.json, checks/numbers.json, shots/`<viewport>-s<step>.png` (steps from 1; viewports 1366x768, 1920x1080, 390x844). The build folder also holds its copied `runtime/`, `build.mjs` and the optional `drawing.mjs`. |
| **On failure** | Node 18+ missing: halt before anything is written, say so. Root folder unreadable: halt, quote the error, write nothing. The folder exists without build.json: halt and ask; never touch it. Gatherer exits non-zero: stop, reason `gather-failed`, stage stays started. coverage.md marks the part `not found`: stage context (files kept), stop, reason `not-found`. Plan not approved: stage stays plan. A check fails: fix and re-run; each check id runs at most 4 times; the same id failing with the same first failed assertion twice in a row trips the breaker first. Either way: status stopped (blocked for the breaker), stage stays at the last completed stage, `last_error: "<check id>: <first failed assertion>"`. No Chromium: build through stage polish; check_features writes every id `not-run`, exits 3; check_numbers runs as normal; status no-browser; last_error `no-browser`; the reply says the page is unverified. |

Only the scripts write build.json, facts.json and story.json; each checks a fixed format in code. Never edit those three by hand. build.json fields, exactly: `slug`, `stage`, `status`, `confidence_flag`, `approved` (`{date, words}` or null), `attempts` (`{<check id>: <runs>}`), `last_error`, `plan_rounds`.

| stage | exit condition (checked by `new_build.mjs stage`) |
|---|---|
| started | build folder and build.json created |
| context | gatherer exited 0; context.json and coverage.md written |
| plan | plan.md written (picture idea, parts, steps, the case, facts) and facts.json holds every fact it lists |
| approved | the user's explicit yes (accepts the plan, asks for no change) recorded in `approved`. A change request: revise plan.md, ask again; `plan_rounds` counts the asks; after the 3rd ask without a yes, stop, reason `no-approval` |
| skeleton | index.html builds with the runtime and every planned part drawn |
| steps | story.json complete: every step has a title, a sidebar, a mini picture and a where-to-check line; every number in it is a fact |
| polish | motion, break-down views and zoom in place |
| verified | `check_features.mjs` and `check_numbers.mjs` both exit 0 |

`status`: `running`, `waiting` (a question is open), `stopped`, `blocked` (breaker), `no-browser`, `finished` (stage verified). Stop reasons in `last_error`: `no-case`, `gather-failed`, `not-found`, `no-approval`, `<check id>: <first failed assertion>`, `breaker: <check id>`, `no-browser`. `confidence_flag` is null until the build ends, then, highest first: `fallback` (no real case; every step says it follows the code path only), `degraded` (a step shows a coverage gap as "not found in the files", or no browser), `normal`.

Checks. checks/features.json holds one result per id, `pass | fail | not-run | n/a`: story-bar, ticks-equal-steps, scrub-follows-timeline, play-auto-pauses, sidebar-every-step, mini-picture-every-step, where-to-check-every-step, zoom, deep-link, reduced-motion, viewports-no-hscroll, line-ends-zero, console-clean, no-secrets, cdn-pinned, breakdowns-open (`n/a` only when plan.md says `Break-down views: none`). checks/numbers.json is id `numbers`: every digit run in visible page text (HTML and SVG text; attributes excluded) is a fact, except step counters and at most 20 `ui_numbers`; every fact re-read from its source keeps its digits (thousands separators removed) or its declared `display` rounding. Locators: `line:<n>`, `json:<pointer>`, `csv:<key column>=<value>:<column>`; sources lie inside the root folder. Exit codes: 0 pass, 1 fail, 3 no browser. LOG.md: one line per script run, `<ISO time> | <stage> | <what> | <result>`.

## State and resume
1. Read build.json (`node scripts/new_build.mjs show <build>`). 2. Restate stage, status and the next unit. 3. Status blocked, or last_error set with that id's attempts at 4: stop and report it. 4. Otherwise continue from the next stage; counted attempts stay counted. Files in the folder may be edited to fix a check; the folder is never deleted or replaced. All memory lives in the build folder: build.json, LOG.md, plan.md and the check reports.

## Workflow
One cycle = one stage. Finish its unit, run `node scripts/new_build.mjs stage <build> <next stage>`; a refusal prints the missing exit condition. `scripts/...` below means this skill's own folder: run `node <this skill's folder>/scripts/<name>` from the user's working folder, never a path relative to the user's folder.

1. **started.** Check `node --version` is 18 or newer. Run `node scripts/new_build.mjs init --root <root> --part "<words>"`. Exit 4: ask once, resume or new (`--new`). Exit 5: halt and ask. Exit 1: quote the error, halt.
2. **context.** Run `node scripts/gather_context.mjs <root> "<words>" --out <build>` (files only; it moves the stage itself). Read coverage.md, then the files under "Read next". Part not found: stop, report what was searched. Settle the case: named, or ask once from up to 5 candidates (`new_build.mjs status <build> waiting --reason case`).
3. **plan.** Read `references/design-interview.md`. Offer 2-3 picture ideas, or dig into the user's own idea. Write plan.md. Add every number and every file:line pointer with `node scripts/facts.mjs add` (it re-reads the source). Run `stage <build> plan`, then show the plan with each step's file:line pointer, each part's real name (script, agent with its model, store), and one line on what the reader gets (a Story timeline to play, pause and drag; a sidebar with its own mini picture for every step; zoom), then stop and wait. Never draw before the explicit yes.
4. **approved.** Explicit yes: `new_build.mjs approve <build> --words "<reply>"`. A change: revise plan.md, `reject --words`, then `stage <build> plan` again. Third ask without a yes: `error <build> no-approval`.
5. **skeleton.** Read `references/drawing.md`. Write the parts into a story draft and save it with `facts.mjs story <build> <draft> --partial`; write `drawing.mjs` in the build folder (optional: the default machine draws every part). Run `node build.mjs` inside the build folder.
6. **steps.** Read `references/steps-and-sidebars.md`. Write every step (sidebar, mini picture, `where` pointers; numbers only as `{{FACT_ID}}`). Save with `facts.mjs story <build> <draft>`, rebuild.
7. **polish.** Add motion (`window.CA_MOTION`), the planned break-down views and their pieces; rebuild.
8. **verified.** Run `node scripts/check_numbers.mjs <build>` and `node scripts/check_features.mjs <build>`. Each counts its run and trips the breaker by itself. On a fail: fix one cause, rebuild, re-run. On BREAKER or STOP: stop and report `last_error`. Exit 3: report the page as unverified. Both exit 0: `stage <build> verified`.

Reply at the end: the path of index.html, stage, status, confidence_flag, the gaps from coverage.md, and the open questions.

## Rules
- Read files only. Never connect to a database, a service or an API; name stores from compose and config files.
- Never put a secret, key, password, email address or private absolute path on the page; `no-secrets` checks this.
- Load GSAP only from the pinned cdnjs URL in `assets/runtime/build.template.mjs`; add no other CDN script.
- Every number on the page comes from facts.json through a `{{FACT_ID}}` placeholder; every step points at a real file:line.
- Keep the plain-language-with-technicality rule from `references/steps-and-sidebars.md`: short plain sentences, and every technical term, file:line and real number kept and explained.

## Files
- Scripts: `scripts/gather_context.mjs`, `scripts/new_build.mjs`, `scripts/facts.mjs`, `scripts/check_features.mjs`, `scripts/check_numbers.mjs`.
- Vendored from anatomy (MIT, `scripts/vendor/LICENSE-anatomy`): `scripts/vendor/iso-kit.mjs`, `scripts/vendor/drive.mjs`, `scripts/vendor/chrome-port.mjs`, `scripts/vendor/line-ends.mjs`.
- Runtime copied into each build: `assets/runtime/story.js`, `assets/runtime/sidebar.js`, `assets/runtime/zoom.js`, `assets/runtime/breakdown.js`, `assets/runtime/shell.css`, `assets/runtime/shell.html`, `assets/runtime/build.template.mjs`.
