# How to test a new skill

Testing happens in Phase 5, after building. The cases live in `.claude/skills-meta/evals/<name>.cases.json` and their human record in `.claude/skills-meta/evals/<name>.md` — outside every skill folder, so skills stay clean and shareable while skill-builder can still re-test any skill later (regression and retirement checks). Exception: when a skill is published outside this repo, copy its eval set into the skill (`<skill>/evals.md`) so it ships with its proof; the master copy stays in skills-meta.

## 0. Structural check — run it first

Run the ship checklist in `skill-template.md` against the written files before a single behavior check. It is mechanical, it is cheap, and it fails for reasons no prompt reveals: a dead reference path, a missing contract, an orphan file, a hedged directive. A skill that fails checklist item 6 fails live in a way that looks like a model problem and is not.

## 1. Write the prompt set (~10 prompts)

`type` is exactly one of: `trigger-positive` | `trigger-negative` | `contract` | `resume`.

- **6–7 `trigger-positive`**: the skill MUST trigger and produce a correct outcome. Use realistic phrasings, including indirect ones ("this is too long" for a brevity skill, not only "use brevity mode").
- **3–4 `trigger-negative`**: the skill must NOT trigger. Pick the nearest lookalikes — requests that share keywords with the description but mean something else.
- **At least one `contract` case for every Tier 2 skill.** Its check is copied **verbatim** from the skill's Output row — same field names, same enumerated values, same path. A check that cannot be copied verbatim means the Output row is too vague to ship, and it goes back to Phase 2.
- **At least one `resume` case for every `multi-session` skill.** Cheap dry form, no long run needed: interrupt after one unit of work, hand the ledger to a fresh session, and assert three things — it names the correct next unit, it does not redo a completed unit, it stops if a blocker is recorded.
- Declare every expected check BEFORE running: a regex that must (or must not) appear, a file that must exist, a command that must exit 0, or a one-line judge question when the check is genuinely subjective.

Write assertions as regex first. Regex is cheap enough to run on every trial and every ablation; a judge call is not. Reserve the judge for checks that are genuinely about quality, and give it a written rubric when you do.

Two files. `evals/<name>.cases.json` holds the runnable cases:

```json
[
  { "id": 1, "prompt": "...", "type": "trigger-positive", "should_trigger": true,
    "expected_checks": [{ "kind": "regex", "pattern": "..." }] },
  { "id": 8, "prompt": "...", "type": "trigger-negative", "should_trigger": false,
    "expected_checks": [{ "kind": "regex_absent", "pattern": "..." }] },
  { "id": 12, "prompt": "...", "type": "contract", "should_trigger": true,
    "expected_checks": [{ "kind": "file_exists", "path": "..." },
                        { "kind": "regex", "pattern": "verdict: (migrated|skipped|needs-human)" }] }
]
```

`evals/<name>.md` holds the human record — what each case is for, and the results history:

```markdown
# Evals: <name>

Cases live in `<name>.cases.json`. Run: `python .claude/skills/skill-builder/scripts/run_evals.py --skill <name> --trials 3`

## Results
| Date | Mode | Pass | Notes |
|------|------|------|-------|
|      | live / trigger-review / ablation | 14/16 | |
```

## 2. Run the checks

**Trigger review** covers the `trigger-positive` and `trigger-negative` cases and nothing else. For each, read only the new skill's description and judge honestly: would this description fire on this prompt? Argue the negative case adversarially. Fix the description until every judgment is right.

Trigger review cannot reach a `contract` or `resume` case. A judgment made from the description alone has no way to see whether the emitted artifact had the right columns. Never report a `contract` case as passing on trigger review.

**Live trials** are therefore required for every `contract` and `resume` case. Run each prompt in a fresh session so no context bleeds between runs:

```powershell
python .claude/skills/skill-builder/scripts/run_evals.py --skill <name> --trials 3
```

**A skill with a human gate needs more than one turn.** A skill whose workflow says "do not continue until the user confirms" will stop at that gate on a single `-p` prompt — correctly — so every check on later behavior becomes unsatisfiable, and the case fails while the skill is working exactly as written. Give such cases a list of turns that walks past each gate, and drive the later turns with `--continue`. Before believing any failure on a gated skill, confirm the run actually reached the phase the check is about.

The mirror of that: an **absence** check only means something once the run reached the phase that would have produced the thing. "No state file appeared" proves a gate refused one only if the run got as far as building. Earlier than that it proves nothing.

Give a case whatever starting state it needs. A case about resuming needs a state artifact seeded first; a case about holding a position needs a disagreement already underway; a case whose skill writes files needs write permission in the workspace, or it fails on a permission prompt that reads like a behavior failure.

Isolate every run. Agents read prior transcripts and scratch files, so a run in a dirty workspace can satisfy a check using context the skill never supplied — a pass that proves nothing.

Grade the outcome against the declared check, never the path the agent took. Behavior is probabilistic: run 2–6 trials per case and score consistency — passing every time — not best of three.

**Ablation runs every time**, not occasionally: the same cases with the skill directory moved out of `.claude/skills/`. Two things fall out of it at once. Cases that pass without the skill are the retirement signal — the base model absorbed the value, so recommend deleting the skill. And any behavior that appears in both runs is a no-op inside the skill; delete those lines.

## 3. After the run

- A failed case → fix the skill, re-run that case. Diagnose by failure class first: never fired is a description problem, wrong-shaped output is a contract problem, lost its place is a horizon problem.
- A real-world failure reported later → add it as a new case to the JSON first, then fix. A fix without a failing case is a guess.
- Record every run under `## Results` with the date, the mode, and the pass count. Record failures that stayed failed — a hidden failure is worse than an open one.
- **A change to a skill must improve its eval score or add new cases.** A change that leaves the score flat and adds nothing is unproven; a change that lowers it is a regression, whatever the intent was.
- Once a case set sits at 100%, keep it as a regression test rather than retiring it. Keep it even after the skill itself is retired: it becomes the guard that tells you when the base model's behavior slips back.
