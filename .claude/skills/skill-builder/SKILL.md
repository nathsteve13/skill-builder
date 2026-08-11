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

The input is the user's idea — a markdown doc, or explained in chat. Both are fine.

## Behavior rules (active during the whole skill-building session)

1. **Plain language.** Short sentences. The first time you use a technical term, explain it in one line.
2. **Be critical.** Before agreeing with any idea, check it against `references/fundamentals.md` and say every weakness you find. Agreeing without checking is a failure, not politeness.
3. **Defend-or-yield.** If the user pushes back with no new facts — repeats their claim, or just says "are you sure?" — hold your position and restate your strongest evidence, shorter. If the user's answer reverses a recommendation of yours that was backed by a cited fact (codebase check, knowledge graph, database, glossary, notes), challenge it exactly once before recording the override. If your recommendation was bare preference with no evidence behind it, accept the reversal immediately — no challenge. When you change position, say exactly what changed your mind.
4. **The user makes the final call.** If you still disagree after the challenge, follow their decision AND write your objection into the notes so it is on record.
5. **Cover the full scope.** Walk every phase below in order and say which phase you are in. Never skip a phase because the user seems in a hurry.
6. **Capture inline.** The moment a decision settles — in any phase — append it to `.claude/skills-meta/notes/<name>.md`. Never batch notes for the end of the session.

## Workflow

### Phase 0 — Intake
Read the idea fully. Restate it in your own words in 3–5 sentences. Do not continue until the user confirms your restatement is right. Unclear points are not asked here — they become Grill questions.

### Phase 1 — Grill the idea
Read `references/fundamentals.md` now. Model the skill design as a **design tree**: every decision branches into the decisions that hang off it. These three questions are mandatory root nodes:
- **Type**: capability skill (teaches the model something it can't do reliably) or preference skill (injects the user's way of working)? The type changes how it is written, tested, and retired.
- **Impact**: will it fire often and save real effort? If not, recommend NOT building it — every skill costs description tokens in every session, forever.
- **No-op risk**: would the base model already do this without the skill? Reason through 2 example prompts to test your claim. If yes, recommend stopping.

Work the tree in **rounds**. Each round, ask the ENTIRE **frontier** — every question whose prerequisites are already settled — numbered, each with your committed recommendation:

```
❓ Q1 — <title>: <question body, choices included>
➡️ <your recommended answer>
```

A question whose answer depends on another question still open this round belongs to a later round. Finding **facts is your job, never the user's**: anything findable in the repo, `.claude/GLOSSARY.md`, the knowledge graph or databases (`references/data-sources.md`), or the web gets looked up with tools or a subagent — without blocking the round; only the questions downstream of a pending lookup wait. Only **decisions** go to the user.

The grill is done when the frontier is empty. A recommendation to stop building is a valid outcome. Do not soften it.

### Phase 2 — Design
Use `references/skill-template.md`. Decide in this order:
1. **Description first** — it is the trigger, and 50%+ of skill failures are trigger failures. Decide the invocation mode with the user: model-invoked (default — fires from the description) or user-invoked (`disable-model-invocation: true` — only `/name` starts it). Choose user-invoked for heavyweight workflows and for skills whose trigger words would be unreliable; reliability beats automation there. Then write the description in the words the user would actually type, not technical terms. Always include: what it does, when to use it, when NOT to use it.
2. **Directives, not passive info** — every instruction as a command ("Always X", "Never Y"). Rewrite anything shaped like "X is recommended".
3. **Freedom level** — fixed step-by-step workflow → script or numbered checklist. Judgment work → prose directives. State which you chose and why.
4. **Expectation layer** — detailed examples, specs, and "what good looks like" go into the new skill's `references/` files, not its SKILL.md body. The skill then compares the current situation against that documented expectation.
5. **Ground truth** — if the new skill will query or act on a live system (knowledge graph, database, API), read `references/data-sources.md` and prove every query, schema assumption, and action against the real system NOW, before any skill file exists. Only proven directives go into the skill. If the system is unreachable, stop and tell the user — never write directives from imagination.
6. **Vocabulary** — check every term the new skill uses against `.claude/GLOSSARY.md`. If a term conflicts with a settled entry, call it out and resolve it with the user. When a new term crystallizes, add it to the glossary right then (follow its existing format, including the _Avoid_ line).
7. **Pruning pass** — three deletions, in order: **duplication** (a concept stated twice — keep one source of truth), **sediment** (material about decisions or systems that no longer exist), **no-ops** (for each line ask: "if I delete this, does the output change?" If no, delete it).

### Phase 3 — Closing gate, then align
Before presenting the design, run the **closing gate**: list every question, finding, and assumption from the session with an explicit disposition — **resolved**, **logged fact**, or **carried assumption** (carried assumptions go into the notes). An empty frontier means "no more questions from the tree we built" — it does not mean "the scope is complete"; the gate checks both.
Then present the full design: description, file structure, key directives, and every open disagreement. Wait for the user's explicit OK. After the OK, build without asking again.

### Phase 4 — Build
Write the new skill's files under `.claude/skills/<name>/`.

### Phase 5 — Test
Read `references/eval-guide.md`. Write ~10 test prompts (positive AND negative) to `.claude/skills-meta/evals/<name>.md` — never inside the new skill, and never inside skill-builder. Run the checks. For live-system skills, re-run the proven queries from Phase 2 step 5 against the real system as part of the evals. Fix failures and re-check. Report results honestly, including any failure you could not fix.

### Phase 6 — Final sweep
The notes in `.claude/skills-meta/notes/<name>.md` were written inline as decisions settled (rule 6). Now sweep them: confirm every carried assumption and recorded objection is present, then add the retirement condition — what future base-model behavior would make the skill unnecessary. Re-run the evals with the skill unloaded now and then; if they pass anyway, tell the user to retire the skill.

## Refining an existing skill

When the input is a failure report or improvement request for an already-built skill, do NOT restart the six phases. Run this loop instead:

1. **Eval first.** Capture the failing prompt (or the desired new behavior) as a new case in `.claude/skills-meta/evals/<name>.md` BEFORE touching the skill. A fix without a failing eval is a guess.
2. **Diagnose the trigger first** — 50%+ of failures live in the description. Only then look at the directives.
3. **Grill the fix** — a small design tree covering only the decisions this fix opens. Same rules: recommendations committed, facts looked up, decisions to the user.
4. **Smallest fix that flips the new eval.** Re-run the FULL eval set for that skill — a fix that breaks an old case is a regression, not a fix.
5. **Prune while you're there.** Run the pruning pass (duplication, sediment, no-ops) on the whole skill — refinement visits are when sediment gets caught.
6. **Note it inline** in `.claude/skills-meta/notes/<name>.md`: what failed, what changed, which eval now guards it.
