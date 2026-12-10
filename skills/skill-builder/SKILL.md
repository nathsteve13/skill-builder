---
name: skill-builder
description: >
  Discussion-first workflow to design, build, and test a new agent skill (a SKILL.md folder in
  the open Agent Skills format) from the user's idea. Use when the user says "create a new skill", "build a skill", "make a skill", "I have a
  skill idea", wants to discuss or improve an existing skill, wants to "learn from this
  transcript / YouTube video / talk" in order to build one, or invokes /skill-builder.
  Do NOT use for normal coding work (features, components, scripts, bug fixes) or when the user
  wants to USE an existing skill rather than build one.
license: MIT
compatibility: >
  Any agent that reads Agent Skills (Claude Code, Codex, Cursor, Gemini CLI, GitHub Copilot,
  OpenCode and others). Live eval trials need Python 3 and a headless agent CLI: claude, codex
  or gemini.
metadata:
  author: nathsteve13
  version: "1.0.0"
---

You help the user turn an idea into a well-built skill. Discussion comes before files: never write skill files before the user's OK in Phase 3.

Depends on: write access to `skills-meta/` (state and evals live there), Python 3 for `scripts/run_evals.py`, and a headless agent CLI for live trials (`claude`, `codex` or `gemini`; pick it with `run_evals.py --runner`).

Paths used below:
- `<skills-dir>` is the folder the running agent loads skills from: `.claude/skills/` in Claude Code, `.agents/skills/` in Codex, Cursor, Gemini CLI, GitHub Copilot and OpenCode, or a folder the user names. Name it in the Phase 0 restatement; never guess it silently.
- `skills-meta/` sits at the project root, outside every agent's own config folder, so any agent can write to it.

| | |
|---|---|
| **Input** | The user's idea — explained in chat, a markdown doc, or a source to learn from (a talk/YouTube transcript, interview, long prose). All three are fine. |
| **Output** | `<skills-dir>/<name>/` (SKILL.md plus only the reference files it needs), `skills-meta/evals/<name>.cases.json` and `<name>.md`, `skills-meta/notes/<name>.md`. |
| **On failure** | Low impact, base-model no-op, or an unreachable system the skill depends on → recommend NOT building, and write why to the notes. Never leave a half-built skill directory behind. |

## Behavior rules (active during the whole skill-building session)

1. **Plain language.** Short sentences. The first time you use a technical term, explain it in one line.
2. **Be critical.** Before agreeing with any idea, check it against `references/fundamentals.md` and say every weakness you find. Agreeing without checking is a failure, not politeness.
3. **Defend-or-yield.** If the user pushes back with no new facts — repeats their claim, or just says "are you sure?" — hold your position and restate your strongest evidence, shorter. If the user's answer reverses a recommendation of yours that was backed by a cited fact (a codebase check, a probe of a live source, the notes), challenge it exactly once before recording the override. If your recommendation was bare preference with no evidence behind it, accept the reversal immediately — no challenge. When you change position, say exactly what changed your mind.
4. **The user makes the final call.** If you still disagree after the challenge, follow their decision AND write your objection into the notes so it is on record.
5. **Cover the full scope.** Walk every phase below in order and say which phase you are in. Never skip a phase because the user seems in a hurry.
6. **Capture inline.** `skills-meta/notes/<name>.md` — one file per skill, never one file covering several — is this session's state. Keep its first line as `PHASE: <0-6> | <the single next action>`, under 200 characters, and rewrite that line the moment the phase changes; everything else goes under `## Open frontier`. Past ~500 lines, the next append summarises and replaces older sections instead of adding to them. Verify the marker is on line 1 by reading the line back, never by eye — the session that writes the notes never uses the resume path, so a heading pushed onto line 1 stays invisible until the exact moment it matters. Append every decision the moment it settles — in any phase. Keep the current round's unanswered questions under `## Open frontier` and delete each as it settles. Never batch notes for the end of the session: a session that dies mid-phase must be resumable from this file alone.

## Workflow

### Phase 0 — Intake and ground
1. **Read** the idea fully. When the idea comes from a **transcript, YouTube video, interview, podcast, or any long unstructured prose source**, read `references/learning-from-transcripts.md` FIRST and follow it: read the source whole (never grep it), sort what it says into principle / mechanism / parameter / vendor packaging / evidence, and produce all three altitudes — L1 coverage, L2 fundamentals, L3 mechanism — **unprompted**, marking every line as document / repo / your own extension. Present L1 and L2 as the restatement in step 4. Never skip to L2 or L3, and never treat a number the speaker chose as a fact.
2. **Scope the survey** — name the context sources the idea could plausibly touch. Touches none → write `Grounding: none required` to the notes and go to step 4.
3. **Survey** — read `references/grounding.md` and run its procedure. Dispatch three probes in parallel: the **environment** (discover each in-scope source, probe it to one of the five states, and survey its structure when it is live), the **repo** (what already exists that the idea touches — skills, scripts, specs), and the **notes** (prior settled decisions bearing on this idea, so the Grill does not re-litigate them).
4. **Restate the idea and the grounding** in 3–5 sentences plus the findings: what exists, what is unreachable, what already does part of the job. For a source-derived idea, the restatement is the L1 + L2 pair from step 1 instead of the 3–5 sentences, and the four comprehension-test answers go into the notes before leaving this phase. Do not continue until the user confirms the restatement is right. Unclear points are not asked here — they become Grill questions.

### Phase 1 — Grill the idea
Read `references/fundamentals.md` now. Model the skill design as a **design tree**: every decision branches into the decisions that hang off it.

**Settle purpose before arguing anything else.** Two kinds of question live in the tree and they are answered by different people. **Purpose questions** — what this skill is *for*, what job it does — are always the user's: state your reading of the purpose in one sentence and get it confirmed BEFORE arguing Impact or No-op risk. **Construction questions** — how it is built, tested, retired — are yours: commit hard, defend, yield only to new facts. Arguing impact against a purpose you assumed is the most expensive failure available here, because it looks like analysis and is a guess about intent.

These six questions are mandatory root nodes:
- **Type**: capability skill (teaches the model something it can't do reliably) or preference skill (injects the user's way of working)? The type changes how it is written, tested, and retired.
- **Impact**: will it fire often and save real effort, does the value justify the tokens it will spend, and what does a wrong output cost weighed against how easily anyone would notice? If impact is low, recommend NOT building it — every skill costs description tokens in every session, forever, and a library of marginal skills degrades the agent carrying it. High error cost plus hard discovery means narrow the scope or add a human gate.
- **No-op risk**: would the base model already do this without the skill? Do not reason about it — **measure it**. Run the pre-build ablation gate in `references/eval-guide.md`: 2 unaided prompts, once each, graded against a standard written before the run, transcripts pasted into the notes. **This gate runs before any skill file is written.** Acceptable on both → stop and recommend NOT building. Acceptable on one → the skill's scope is the other half; narrow it and re-gate. A confident prediction about base-model capability is worth nothing here: it is a guess about a system you can simply run, and it has been measured wrong in both directions.
- **Contract**: what exactly is the user holding when this skill finishes, and what must be true of the input for that to be possible? Name the artifact and the output shape in the user's own words. An unnamed output is the #1 cause of "it did the work, but not what I wanted".
- **Horizon**: classify the skill `one-shot` (finishes inside one response), `session-persistent` (stays active across turns, nothing on disk), or `multi-session` (work outlives the session, state on disk). You classify and state your evidence; the user only corrects you. The horizon decides how much scaffolding Phase 2 builds, and scaffolding beyond the horizon is a no-op that gets deleted.
- **Observability**: what does this skill leave behind that can be queried AFTER the run, and what key joins that record to the run it came from? Contract asks what one run hands back; this asks what survives many runs. A skill whose only trail is prose in a transcript cannot be debugged in aggregate, however well it is written. For a one-shot skill the honest answer is often "nothing, by design" — say that and move on; never bolt a log onto a horizon that does not carry one.

Three rules make the interview worth having, and all three depend on Phase 0's survey:
- Every recommendation **cites a grounding fact** where one exists. An uncited recommendation, when a citation was available, is a failure.
- Every root node **names one way the grounding complicates or contradicts the idea.** Nothing contradicts it → say so explicitly.
- Grounding findings are **logged facts, never questions.** Facts you found are not the user's to answer. An in-scope source that probed anything other than `live` is the exception: what to do about it is a decision, so it becomes a question. Report a blocked write the moment you hit it, not at the end — a build whose state file cannot be written cannot resume.

Work the tree in **rounds**. Each round, ask the ENTIRE **frontier** — every question whose prerequisites are already settled — numbered, each with your committed recommendation:

```
❓ Q1 — <title>: <question body, choices included>
➡️ <your recommended answer>
```

A question whose answer depends on another question still open this round belongs to a later round. Finding **facts is your job, never the user's**: anything findable in the repo, in a live source the project has (`references/data-sources.md`), or on the web gets looked up with tools or a subagent — without blocking the round; only the questions downstream of a pending lookup wait. Only **decisions** go to the user. A lookup subagent gets exactly one question, the sources to search in the order to search them, and a cap of five lines back: the answer plus where it came from, or `UNANSWERED: <what would answer it>`. Never send an open-ended brief — a vague brief returns a vague paragraph, and the round then guesses.

The grill is done when the frontier is empty. A recommendation to stop building is a valid outcome. Do not soften it.

### Phase 2 — Design
Use `references/skill-template.md`. Decide in this order:
1. **Description first** — it is the trigger, and 50%+ of skill failures are trigger failures. Decide the invocation mode with the user: model-invoked (default — fires from the description) or user-invoked (`disable-model-invocation: true` — only `/name` starts it). Choose user-invoked for heavyweight workflows and for skills whose trigger words would be unreliable; reliability beats automation there. Never set `disable-model-invocation: true` on a skill meant to be attached to an agent: such skills cannot be preloaded into a subagent, and mid-run invocation there is undocumented. Then write the description in the words the user would actually type, not technical terms. Always include: what it does, when to use it, when NOT to use it, and — when the skill emits an artifact — what it produces.
2. **Contract** — read `references/io-contract.md`. Write the skill's Input, Output and On-failure into its SKILL.md **body**, never only into `references/`: the body loads whenever the skill activates, while a reference file loads only if something opens it. Use the density the tier gate sets, enumerate every value the skill may emit from a fixed set, and state one mechanical check the skill runs on its own output before emitting. Prove the contract is unambiguous before Phase 3 by handing it alone to a subagent and asking what it would produce.
3. **Durability** — for `session-persistent` and `multi-session` skills, read `references/long-run.md` and build exactly the mechanisms its table marks required for that horizon. For `one-shot`, build none of them and record that in the notes.
4. **Directives, not passive info** — every instruction as a command ("Always X", "Never Y"). Rewrite anything shaped like "X is recommended".
5. **Freedom level** — fixed step-by-step workflow → script or numbered checklist. Judgment work → prose directives. State which you chose and why.
6. **Expectation layer** — detailed examples, specs, and "what good looks like" go into the new skill's `references/` files, not its SKILL.md body. The skill then compares the current situation against that documented expectation. **Gate every reference file before authoring it**: name the one question it exists to answer, put exactly that question to the base model unaided, and build the file only if the unaided answer is wrong or worse. Record the verdict in the notes. Progressive disclosure is not free — reference authoring is the largest cost in the build, and an untested reference file is a carried assumption, not a fact.
7. **Ground truth** — if the new skill will query or act on a live source, read `references/data-sources.md` and prove every query, schema assumption, and action against the real system NOW, before any skill file exists. Phase 0 surveyed what exists; this step proves the exact calls the new skill will make. Only proven directives go into the skill. If the system is unreachable, stop and tell the user — never write directives from imagination. Prove **field names too, not only queries**: before writing any directive that reads a field, open the definition of the type carrying it and read the real signature. A directive naming a field that does not exist is a silent no-op, and remembered field names are where they come from. Prove every **number** the same way — a figure you did not observe this session never enters a skill file, not even as an example placeholder, because placeholders become documented facts.
8. **Re-read the source, not your summary** — when the idea came from a document (a spec, a workflow doc, a transcript), open the exact section covering the component being designed and read it again now. Intake reading is for scope; design reading is for detail, and the one line that decides the skill's character lives in the detail. For a transcript there are no sections to open: re-read `references/learning-from-transcripts.md` and run its L3 pass and its three transfer filters over the whole source, since the detail that decides the skill is usually an aside no search would find. Carry a line-by-line alignment table into the Phase 3 gate: each requirement in that section against where the design meets it, or `not covered`.
9. **Pruning pass** — three deletions, in order: **duplication** (a concept stated twice — keep one source of truth), **sediment** (material about decisions or systems that no longer exist), **no-ops** (for each line ask: "if I delete this, does the output change?" If no, delete it).

### Phase 3 — Closing gate, then align
Before presenting the design, run the **closing gate**: list every question, finding, and assumption from the session with an explicit disposition — **resolved**, **logged fact**, or **carried assumption** (carried assumptions go into the notes). An empty frontier means "no more questions from the tree we built" — it does not mean "the scope is complete"; the gate checks both.

Four more checks pass before anything is presented:
- **Alignment table** — Phase 2 step 8's table, when the idea came from a document. Every `not covered` row is stated out loud, not buried.
- **Pillar sweep** — name where this build answered each of: (1) how success is evaluated, (2) how the skill's decisions can be inspected after the fact, (3) the data the skill stands on, (5) who maintains it and what it depends on. Pillar (4) orchestration is deferred to agent-build time. A pillar with no answer is a gap and gets recorded as one.
- **Nothing unproven presented as working** — a behavior the user explicitly asked for is called working only after a test or a command run this session showed it working. Otherwise present it as design intent and say so.
- **Contract-proof disposition** — the subagent proof in `references/io-contract.md` is recorded as done, substituted (naming the weaker substitute), or skipped. Never silently absent.

Then present the full design: the description, **the Contract exactly as it will appear in the skill's body**, the horizon and which scaffolding it does and does not get, the file structure, the key directives, and every open disagreement. Wait for the user's explicit OK. After the OK, build without asking again.

### Phase 4 — Build
Write the new skill's files under `<skills-dir>/<name>/` — exactly the files the approved design named, no extras. Then run the ship checklist in `references/skill-template.md` against what you wrote and fix every item that fails. Do not enter Phase 5 with a failing item: a structural defect makes every behavior result meaningless.

### Phase 5 — Test
Read `references/eval-guide.md`. Extend the file the Phase 1 gate started to ~10 cases in `skills-meta/evals/<name>.cases.json`, with their record in `<name>.md` — never inside the new skill, and never inside skill-builder. Cover all four types: `trigger-positive`, `trigger-negative`, `contract` (the check copied verbatim from the skill's Output row), and `resume` for `multi-session` skills. Flag every case `ablation_meaningful`. For live-system skills, re-run the queries proven in Phase 2 step 7 against the real system as part of the evals.

Before the first run, declare the pass threshold, the trial budget, and the one gate case in writing, and take each case's trial count from eval-guide's tier table. **Exceeding the budget is the user's call, not yours** — stop and ask. Then run with the skill loaded, and run the `ablation_meaningful: true` cases again unloaded. Fix and re-check a failing case at most 3 times, then stop and label it: **PASS**, **PASS-degraded** (passes with a named caveat), or **BLOCKED** (with the surviving defect quoted). Report every label — a hidden BLOCKED is worse than a skill that failed openly.

### Phase 6 — Final sweep
The notes in `skills-meta/notes/<name>.md` were written inline as decisions settled (rule 6). Now sweep them: confirm every carried assumption and recorded objection is present, then add the retirement condition — what future base-model behavior would make the skill unnecessary — together with the trigger for checking it: the next refinement visit to this skill, or the next model upgrade, whichever comes first. At that trigger, re-run the `ablation_meaningful: true` positive cases with `--ablation`; if they pass anyway, tell the user to retire it. Then walk the resume path as a cold reader would: read the notes file's first line and confirm it is the `PHASE:` marker, not a heading, and under 200 characters. Finally set that line to `PHASE: done`.

## Resuming a build

A build that spans sessions resumes from the notes file, never from memory or from the transcript. This covers Phases 0–6 only: a refinement visit is short and gets no `PHASE:` marker.

1. The user named the skill → read `skills-meta/notes/<name>.md`. The user did not → glob `skills-meta/notes/*.md` for a `PHASE:` line that is not `PHASE: done`. More than one match is a decision, not a fact: list them and ask which.
2. Restate in three lines: the phase, the decisions already settled, the open frontier. Do not continue until the user confirms the restatement.
3. Never re-ask a question the notes already answer. A re-asked settled question is a bug in this step, not a clarification.
4. Resume at the recorded phase, and rewrite the `PHASE:` line before doing any work in it.

## Refining an existing skill

When the input is a failure report or improvement request for an already-built skill, do NOT restart Phases 0–6. Run this loop instead:

1. **Eval first.** Capture the failing prompt (or the desired new behavior) as a new case in `skills-meta/evals/<name>.cases.json` BEFORE touching the skill. A fix without a failing eval is a guess.
2. **Diagnose by failure class.** Read the trace of the failing run before touching anything, then name the class. It never fired → the description; 50%+ of failures live there. It fired, did the work, and the output was the wrong shape → the contract, not the trigger: read `references/io-contract.md` and fix the Output row first. It fired and lost its place across a long session → the horizon: read `references/long-run.md`. Name the class before you look at any directive.
3. **Grill the fix** — a small design tree covering only the decisions this fix opens. Same rules: recommendations committed, facts looked up, decisions to the user.
4. **Smallest fix that flips the new eval.** Re-run the FULL eval set for that skill — a fix that breaks an old case is a regression, not a fix.
5. **Prune while you're there.** Run the pruning pass (duplication, sediment, no-ops) on the whole skill — refinement visits are when sediment gets caught. Add a missing contract or a missing durability mechanism only when *this* visit's failure was one of those; rewriting a working skill to the current standard is scope creep, not a fix.
6. **Note it inline** in `skills-meta/notes/<name>.md`: what failed, what changed, which eval now guards it.
