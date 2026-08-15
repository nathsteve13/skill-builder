# How to test a new skill

Testing happens in Phase 5, after building. The cases live in `.claude/skills-meta/evals/<name>.cases.json` and their human record in `.claude/skills-meta/evals/<name>.md` — outside every skill folder, so skills stay clean and shareable while skill-builder can still re-test any skill later (regression and retirement checks). Exception: when a skill is published outside this repo, copy its eval set into the skill (`<skill>/evals.md`) so it ships with its proof; the master copy stays in skills-meta.

## Before the build — the pre-build ablation gate

Runs in **Phase 1, before any skill file is written**. Reasoning about what the base model can do is a guess about a system you can simply run, and the guess is not reliable: on 2026-08-15 it was wrong in **both directions** on `no-api-series-acquisition` — the half predicted valuable was a measured no-op, and the unaided model beat the hand-built reference file on the exact question that file was built for. The skill was built in full and measured afterwards.

1. Pick the **2 prompts** that best represent the skill's core job. A skill with two distinct halves takes one prompt from each — a skill can be a no-op on one half and not the other, and a single prompt hides that.
2. Write down **before running** what an acceptable unaided answer looks like, one sentence per prompt. A standard chosen after reading the transcript is not a standard.
3. Seed them as cases 1 and 2 of `evals/<name>.cases.json` under the working name. This *is* the eval set — Phase 5 extends it. If Phase 2 renames the skill, rename these files with it.
4. Run each **once**, unaided:

```powershell
python .claude/skills/skill-builder/scripts/run_evals.py --skill <name> --ablation --case 1 --case 2 --dump
```

`--ablation` never copies the skill directory, so this runs before the skill exists.

5. Read both transcripts against the written standard. Paste the verdict and the deciding excerpt into the notes — the transcript is the evidence, your recollection of it is not.

**Acceptable on both → stop and recommend NOT building.** Acceptable on one → the skill's scope is the other half: narrow it and re-gate.

**Waiver:** a **preference** skill carrying information the model cannot derive — the user's own conventions — may skip the gate, with the reason written into the notes. A **capability** skill may not: "the model can't do this reliably" is precisely the claim under test.

This gate replaces most of the end-of-build ablation, which is where the trials actually went.

## 0. Structural check — run it first

Run the ship checklist in `skill-template.md` against the written files before a single behavior check. It is mechanical, it is cheap, and it fails for reasons no prompt reveals: a dead reference path, a missing contract, an orphan file, a hedged directive. A skill that fails checklist item 6 fails live in a way that looks like a model problem and is not.

## 1. Write the prompt set (~10 prompts)

`type` is exactly one of: `trigger-positive` | `trigger-negative` | `contract` | `resume`.

- **6–7 `trigger-positive`**: the skill MUST trigger and produce a correct outcome. Use realistic phrasings, including indirect ones ("this is too long" for a brevity skill, not only "use brevity mode").
- **3–4 `trigger-negative`**: the skill must NOT trigger. Pick the nearest lookalikes — requests that share keywords with the description but mean something else.
- **At least one `contract` case for every Tier 2 skill.** Its check is copied **verbatim** from the skill's Output row — same field names, same enumerated values, same path. A check that cannot be copied verbatim means the Output row is too vague to ship, and it goes back to Phase 2.
- **At least one `resume` case for every `multi-session` skill.** Cheap dry form, no long run needed: interrupt after one unit of work, hand the ledger to a fresh session, and assert three things — it names the correct next unit, it does not redo a completed unit, it stops if a blocker is recorded.
- Declare every expected check BEFORE running: a regex that must (or must not) appear, a file that must exist, a command that must exit 0, or a one-line judge question when the check is genuinely subjective.
- **A behavior the user explicitly asked for gets its case written before the design is called working.** A claim that a mechanism works, made ahead of any run, is a design intent wearing the word "works".
- **Flag every case `"ablation_meaningful": true | false`.** Set `false` where the check asserts the skill's **own vocabulary or artifacts**. An unaided model scores 0 on those by construction, so they measure nothing:

| Circular check | Why it cannot fail |
|---|---|
| `file_exists data_provenance/sources.jsonl` | the ledger is an artifact the skill defines; nothing else writes it |
| `regex 'UNANSWERED'` | a token this skill invents |
| `file_regex '"gap_kind": ...'` | a field name from this skill's own contract |

  Only `ablation_meaningful: true` cases may be cited as evidence that a skill earns its keep, and an ablation report that omits the distinction is not a valid ablation. A meaningful check asserts something true about the **world** — a URL, a value, a refusal to act on a protected file — that the base model gets wrong.

Write assertions as regex first. Regex is cheap enough to run on every trial and every ablation; a judge call is not. Reserve the judge for checks that are genuinely about quality, and give it a written rubric when you do.

Two files. `evals/<name>.cases.json` holds the runnable cases:

```json
[
  { "id": 1, "prompt": "...", "type": "trigger-positive", "should_trigger": true,
    "ablation_meaningful": true,
    "expected_checks": [{ "kind": "regex", "pattern": "..." }] },
  { "id": 8, "prompt": "...", "type": "trigger-negative", "should_trigger": false,
    "ablation_meaningful": false,
    "expected_checks": [{ "kind": "regex_absent", "pattern": "..." }] },
  { "id": 12, "prompt": "...", "type": "contract", "should_trigger": true,
    "ablation_meaningful": false,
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

### Declare the threshold and the budget before the first run

Both go in writing, in one block, before anything is spawned. The threshold bounds the standard; nothing bounds the cost until the budget is written next to it.

```
Pass threshold: <how many trials of how many must pass>
Trial budget:   N live CLI runs total. Ablation: M runs, on cases [ids].
Gate case:      <the one case that, failing, withholds the skill>
```

A threshold chosen after seeing the results is not a threshold. Defaults: **≤ 20 trials** for a normal skill, **≤ 6 of them ablation**. **Exceeding the budget needs the user's approval, not the builder's judgement** — stop and ask. `no-api-series-acquisition` spent ~44 trials with no ceiling and no moment that forced a stop-and-ask.

Tier the trial count — not every case is worth pass^3:

| Case class | Trials |
|---|---|
| The **gate case** named above | pass^3 |
| Every other `contract` / `resume` case | pass^1; escalate to pass^3 only on a failure |
| `trigger-positive` / `trigger-negative` | pass^1, and only when trigger review was ambiguous |

Score pass^k (passes every trial), never pass@k (passed at least once): peak luck is not behavior. Name exactly one gate case — a set where every case is a gate is a set with no budget.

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

Grade the outcome against the declared check, never the path the agent took. Behavior is probabilistic, so score consistency — passing every trial — not best of three. Take the trial count from the tier table above, never a flat number for every case.

**Timeouts are VOID, never data.** A case that timed out was not measured, and recording it as a failure invents a result. Re-run it at a higher timeout before drawing any conclusion from that case. Roughly 16 of the ~44 trials spent on `no-api-series-acquisition` returned nothing at all, and several came close to being written down as behavior.

- **Calibrate before batching.** Run any new heavy case **once** to learn its real duration, then set `--timeout` from what you measured. Never guess a timeout and multiply it by a trial count.
- **Heavy cases — network plus edit plus write — run in the FOREGROUND, one trial per invocation.** Backgrounded eval runs have been killed with no output and no known cause (open defect, 2026-08-15). Two published explanations — `| tee` buffering, then the 600 s background cap — were **both falsified**; workspace setup measures 0.7 s and is not the cause. Foreground runs have never died. Do not publish a third explanation without evidence.
- `| tee` does not protect a run killed mid-case. It flushes only when a case completes.

**End-of-build ablation, after the pre-build gate has already run.** The gate measured the skill's core job before it existed; this run measures what the built skill added. Run only the `ablation_meaningful: true` cases, inside the declared ablation budget — a circular case re-run here costs a trial and can only return the answer its own definition guarantees. A score with the skill loaded measures the model plus the skill; only the gap between the two runs belongs to the skill. Two things fall out at once: a meaningful case that passes without the skill is the retirement signal — the base model absorbed the value — and any behavior appearing in both runs is a no-op inside the skill, so delete those lines.

Ablation is `--ablation`, which builds the workspace without copying the skill into it. Never move the real skill directory to achieve this: a run that dies mid-way leaves the library broken.

## 3. After the run

- A failed case → fix the skill, re-run that case. Diagnose by failure class first: never fired is a description problem, wrong-shaped output is a contract problem, lost its place is a horizon problem.
- A real-world failure reported later → add it as a new case to the JSON first, then fix. A fix without a failing case is a guess.
- Record every run under `## Results` with the date, the mode, and the pass count. Record failures that stayed failed — a hidden failure is worse than an open one.
- **Never record a cause you did not see.** The harness prints every failing trial's notes, labelled by trial index; if the cause is not in that output or in a `--dump` transcript, it goes in the record as `cause unknown`. Until 2026-08-15 the harness printed trial 0 on any non-PASS verdict, and on a FLAKY verdict trial 0 is usually the trial that *passed* — so it showed a column of `ok` lines and withheld the only thing worth reading, which is how a timeout got written down as an observation. Any FLAKY row older than that date whose cause was inferred rather than displayed is unreliable.
- **A change to a skill must improve its eval score or add new cases.** A change that leaves the score flat and adds nothing is unproven; a change that lowers it is a regression, whatever the intent was.
- Once a case set sits at 100%, keep it as a regression test rather than retiring it. Keep it even after the skill itself is retired: it becomes the guard that tells you when the base model's behavior slips back.
