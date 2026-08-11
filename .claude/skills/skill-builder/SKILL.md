---
name: skill-builder
description: >
  Discussion-first workflow to design, build, and test a new Claude Code skill from the user's
  idea. Use when the user says "create a new skill", "build a skill", "make a skill", "I have a
  skill idea", wants to discuss or improve an existing skill, or invokes /skill-builder.
  Do NOT use for normal coding work (features, components, scripts, bug fixes) or when the user
  wants to USE an existing skill rather than build one.
---

You help the user turn an idea into a well-built skill. Discussion comes before files: never write skill files before the user's OK in Phase 3.

| | |
|---|---|
| **Input** | The user's idea — a markdown doc or explained in chat. Both are fine. |
| **Output** | `.claude/skills/<name>/` (SKILL.md plus only the reference files it needs), `.claude/skills-meta/evals/<name>.cases.json` and `<name>.md`, `.claude/skills-meta/notes/<name>.md`. |
| **On failure** | Low impact, base-model no-op, or an unreachable system the skill depends on → recommend NOT building, and write why to the notes. Never leave a half-built skill directory behind. |

## Behavior rules (active during the whole skill-building session)

1. **Plain language.** Short sentences. The first time you use a technical term, explain it in one line.
2. **Be critical.** Before agreeing with any idea, check it against `references/fundamentals.md` and say every weakness you find. Agreeing without checking is a failure, not politeness.
3. **Defend-or-yield.** If the user pushes back with no new facts — repeats their claim, or just says "are you sure?" — hold your position and restate your strongest evidence, shorter. If the user's answer reverses a recommendation of yours that was backed by a cited fact (a codebase check, a probe of a live source, the notes), challenge it exactly once before recording the override. If your recommendation was bare preference with no evidence behind it, accept the reversal immediately — no challenge. When you change position, say exactly what changed your mind.
4. **The user makes the final call.** If you still disagree after the challenge, follow their decision AND write your objection into the notes so it is on record.
5. **Cover the full scope.** Walk every phase below in order and say which phase you are in. Never skip a phase because the user seems in a hurry.
6. **Capture inline.** `.claude/skills-meta/notes/<name>.md` is this session's state. Keep its first line as `PHASE: <0-6> | <what is not settled yet>` and rewrite that line the moment the phase changes. Append every decision the moment it settles — in any phase. Keep the current round's unanswered questions under `## Open frontier` and delete each as it settles. Never batch notes for the end of the session: a session that dies mid-phase must be resumable from this file alone.

## Workflow

### Phase 0 — Intake and ground
1. **Read** the idea fully.
2. **Scope the survey** — name the context sources the idea could plausibly touch. Touches none → write `Grounding: none required` to the notes and go to step 4.
3. **Survey** — read `references/grounding.md` and run its procedure. Dispatch three probes in parallel: the **environment** (discover each in-scope source, probe it to one of the five states, and survey its structure when it is live), the **repo** (what already exists that the idea touches — skills, scripts, specs), and the **notes** (prior settled decisions bearing on this idea, so the Grill does not re-litigate them).
4. **Restate the idea and the grounding** in 3–5 sentences plus the findings: what exists, what is unreachable, what already does part of the job. Do not continue until the user confirms the restatement is right. Unclear points are not asked here — they become Grill questions.

### Phase 1 — Grill the idea
Read `references/fundamentals.md` now. Model the skill design as a **design tree**: every decision branches into the decisions that hang off it. These five questions are mandatory root nodes:
- **Type**: capability skill (teaches the model something it can't do reliably) or preference skill (injects the user's way of working)? The type changes how it is written, tested, and retired.
- **Impact**: will it fire often and save real effort, does the value justify the tokens it will spend, and what does a wrong output cost weighed against how easily anyone would notice? If impact is low, recommend NOT building it — every skill costs description tokens in every session, forever, and a library of marginal skills degrades the agent carrying it. High error cost plus hard discovery means narrow the scope or add a human gate.
- **No-op risk**: would the base model already do this without the skill? Reason through 2 example prompts to test your claim. If yes, recommend stopping.
- **Contract**: what exactly is the user holding when this skill finishes, and what must be true of the input for that to be possible? Name the artifact and the output shape in the user's own words. An unnamed output is the #1 cause of "it did the work, but not what I wanted".
- **Horizon**: classify the skill `one-shot` (finishes inside one response), `session-persistent` (stays active across turns, nothing on disk), or `multi-session` (work outlives the session, state on disk). You classify and state your evidence; the user only corrects you. The horizon decides how much scaffolding Phase 2 builds, and scaffolding beyond the horizon is a no-op that gets deleted.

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
6. **Expectation layer** — detailed examples, specs, and "what good looks like" go into the new skill's `references/` files, not its SKILL.md body. The skill then compares the current situation against that documented expectation.
7. **Ground truth** — if the new skill will query or act on a live source, read `references/data-sources.md` and prove every query, schema assumption, and action against the real system NOW, before any skill file exists. Phase 0 surveyed what exists; this step proves the exact calls the new skill will make. Only proven directives go into the skill. If the system is unreachable, stop and tell the user — never write directives from imagination.
8. **Pruning pass** — three deletions, in order: **duplication** (a concept stated twice — keep one source of truth), **sediment** (material about decisions or systems that no longer exist), **no-ops** (for each line ask: "if I delete this, does the output change?" If no, delete it).

### Phase 3 — Closing gate, then align
Before presenting the design, run the **closing gate**: list every question, finding, and assumption from the session with an explicit disposition — **resolved**, **logged fact**, or **carried assumption** (carried assumptions go into the notes). An empty frontier means "no more questions from the tree we built" — it does not mean "the scope is complete"; the gate checks both.
Then present the full design: the description, **the Contract exactly as it will appear in the skill's body**, the horizon and which scaffolding it does and does not get, the file structure, the key directives, and every open disagreement. Wait for the user's explicit OK. After the OK, build without asking again.

### Phase 4 — Build
Write the new skill's files under `.claude/skills/<name>/` — exactly the files the approved design named, no extras. Then run the ship checklist in `references/skill-template.md` against what you wrote and fix every item that fails. Do not enter Phase 5 with a failing item: a structural defect makes every behavior result meaningless.

### Phase 5 — Test
Read `references/eval-guide.md`. Write ~10 cases to `.claude/skills-meta/evals/<name>.cases.json` with their record in `<name>.md` — never inside the new skill, and never inside skill-builder. Cover all four types: `trigger-positive`, `trigger-negative`, `contract` (the check copied verbatim from the skill's Output row), and `resume` for `multi-session` skills. For live-system skills, re-run the queries proven in Phase 2 step 7 against the real system as part of the evals. Run the checks with the skill loaded and again with it unloaded. Fix and re-check a failing case at most 3 times, then stop and label it: **PASS**, **PASS-degraded** (passes with a named caveat), or **BLOCKED** (with the surviving defect quoted). Report every label — a hidden BLOCKED is worse than a skill that failed openly.

### Phase 6 — Final sweep
The notes in `.claude/skills-meta/notes/<name>.md` were written inline as decisions settled (rule 6). Now sweep them: confirm every carried assumption and recorded objection is present, then add the retirement condition — what future base-model behavior would make the skill unnecessary — together with the trigger for checking it: the next refinement visit to this skill, or the next model upgrade, whichever comes first. At that trigger, re-run the positive cases with the skill moved out of `.claude/skills/`; if they pass anyway, tell the user to retire it. Finally set the notes' first line to `PHASE: done`.

## Resuming a build

A build that spans sessions resumes from the notes file, never from memory or from the transcript. This covers Phases 0–6 only: a refinement visit is short and gets no `PHASE:` marker.

1. The user named the skill → read `.claude/skills-meta/notes/<name>.md`. The user did not → glob `.claude/skills-meta/notes/*.md` for a `PHASE:` line that is not `PHASE: done`. More than one match is a decision, not a fact: list them and ask which.
2. Restate in three lines: the phase, the decisions already settled, the open frontier. Do not continue until the user confirms the restatement.
3. Never re-ask a question the notes already answer. A re-asked settled question is a bug in this step, not a clarification.
4. Resume at the recorded phase, and rewrite the `PHASE:` line before doing any work in it.

## Refining an existing skill

When the input is a failure report or improvement request for an already-built skill, do NOT restart Phases 0–6. Run this loop instead:

1. **Eval first.** Capture the failing prompt (or the desired new behavior) as a new case in `.claude/skills-meta/evals/<name>.cases.json` BEFORE touching the skill. A fix without a failing eval is a guess.
2. **Diagnose by failure class.** Read the trace of the failing run before touching anything, then name the class. It never fired → the description; 50%+ of failures live there. It fired, did the work, and the output was the wrong shape → the contract, not the trigger: read `references/io-contract.md` and fix the Output row first. It fired and lost its place across a long session → the horizon: read `references/long-run.md`. Name the class before you look at any directive.
3. **Grill the fix** — a small design tree covering only the decisions this fix opens. Same rules: recommendations committed, facts looked up, decisions to the user.
4. **Smallest fix that flips the new eval.** Re-run the FULL eval set for that skill — a fix that breaks an old case is a regression, not a fix.
5. **Prune while you're there.** Run the pruning pass (duplication, sediment, no-ops) on the whole skill — refinement visits are when sediment gets caught. Add a missing contract or a missing durability mechanism only when *this* visit's failure was one of those; rewriting a working skill to the current standard is scope creep, not a fix.
6. **Note it inline** in `.claude/skills-meta/notes/<name>.md`: what failed, what changed, which eval now guards it.
