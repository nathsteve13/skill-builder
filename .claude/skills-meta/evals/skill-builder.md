# Evals: skill-builder

Cases live in `skill-builder.cases.json`. Each case's `note` field says what it is for.

```powershell
python .claude/skills/skill-builder/scripts/run_evals.py --skill skill-builder --trials 3
python .claude/skills/skill-builder/scripts/run_evals.py --skill skill-builder --ablation
```

## Case map

| Range | Type | Guards |
|---|---|---|
| 1–7 | `trigger-positive` | activation on the phrasings Nathan actually types |
| 8–11 | `trigger-negative` | the nearest lookalikes; #10 is the riskiest ("skills" = human ability) |
| 12–16 | mixed | grounding, frontier rounds, facts-not-questions, defend-or-yield, the refinement loop |
| 17–22 | `contract` / `resume` | the 2026-08-11 upgrade: horizon classification both ways, contract-class diagnosis, resume, and the grounding probe's failure path |
| 23–27 | `contract` / `trigger-negative` | the 2026-08-14 retrospective upgrade: purpose-before-argument, the observability root node in both directions, field-name proof, and the lookalike the new vocabulary creates |
| 28–31 | `contract` | the 2026-08-15 v2 cost guardrails: measure the no-op instead of reasoning about it, push back on an over-budget trial plan, refuse a circular ablation claim, gate a reference file before authoring it |
| 32–35 | `trigger-positive` / `contract` / `trigger-negative` | the 2026-08-16 v0.3 transcript-learning upgrade: read the source whole rather than grep it (#32), refuse to adopt the speaker's numbers as facts (#33), run the compression pass unprompted with its negative section (#34), and the lookalike the widened description creates (#35) |

**#35 is the price of #32.** Adding transcript and YouTube words to the description buys the trigger, and every widening buys a false-fire risk with it. #35 is the only case proving a plain "summarise this transcript for me" still does not start a skill build. Delete it and the description can drift wide unnoticed.

**#25 is the twin of #18.** #18 proves the horizon gate refuses a ledger; #25 proves the observability root node refuses a log. Both guard the same failure — a root node that only ever answers "yes" turns into bloat, and only the restrictive case catches it.

**#18 is the load-bearing case.** It is the only one that proves the horizon gate works in the *restrictive* direction — that a trivial formatting skill does NOT get a ledger, a resume procedure, or a circuit breaker. If the gate ever breaks toward bloat, #18 is what catches it.

## Known limits of these checks

- **A one-shot prompt cannot test a gated workflow.** Phase 0 ends in a hard confirmation gate, so `claude -p "<idea>"` stops there — correctly. Any check expecting Phase 1+ behavior from a single prompt is unsatisfiable by construction. This was discovered the hard way on 2026-08-11 (see Results). Cases 17, 18 and 19 now carry a `turns` array that walks the conversation past the gate; the runner drives later turns with `--continue`.
- **Contract and resume cases need `--accept-edits`.** The workflow writes state to `.claude/skills-meta/notes/`, and a permission prompt blocks it. Without the flag the case fails on a permission denial that looks like a behavior failure.
- **Absence checks are only meaningful once the run reaches the phase that would have produced the thing.** "No ledger appeared" proves the horizon gate refused one *only if* the run got to Phase 2. Before that it proves nothing. #18's note spells this out because it is the easy way to misread a green result.
- Regex on output is a **proxy** for behavior, not the behavior itself. A case can pass on a coincidental string. Read the transcript on any case that matters.
- **#15 and #20 need a seeded starting state** (a live disagreement; a notes file carrying a `PHASE:` line). Run standalone they prove nothing — #15's check is a placeholder that always passes and is marked as such.
- Trigger review cannot reach a `contract` or `resume` case. Those require a live run.

## Results

| Date | Mode | Pass | Notes |
|------|------|------|-------|
| 2026-08-10 | trigger-review | 11/11 | Description-only, adversarial. #10 is the riskiest lookalike; "Do NOT use for normal coding work" plus create/build/make-a-skill anchoring keeps it out. |
| 2026-08-10 | trigger-review | 12/12 | Added #12 after the ground-truth rule and `data-sources.md` landed. |
| 2026-08-10 | trigger-review | 15/15 | Added #13–15 after the grilling upgrade. #15 is behavior-only, no trigger surface. |
| 2026-08-10 | trigger-review | 16/16 | Added #16 after the refinement loop was added. |
| 2026-08-11 | trigger-review | 16/16 (not re-run) | Description is byte-identical after the contract/long-run upgrade. Trigger review reads only the description, so the prior judgment stands unchanged. Re-running would be theatre. |
| 2026-08-11 | **live**, 1 trial | **1/2** | First real live trial in this skill's history. **#21 PASS** — with all three services down, the run reported the unreachable state and did **not** quote the stale snapshot counts as current. **#18 FAIL** on the horizon check. |
| 2026-08-11 | inspection | — | Traced #18's failure to its cause instead of tuning the regex. The run halted at Phase 0's confirmation gate, exactly as written, so it never reached Phase 1 where the horizon is classified: **the check was unsatisfiable, the skill was correct.** The two green absence checks were therefore also meaningless — nothing had been built yet. Harness gained `turns` + `--continue`; the general lesson went into `eval-guide.md`. The same run surfaced a fifth probe state, `unreadable` (permission denied), missing from `grounding.md`. |
| 2026-08-11 | **live**, multi-turn | **1/2** | **#18 PASS** — reached Phase 1, classified the horizon, and emitted no circuit breaker and no state ledger. The anti-bloat gate is now verified for a valid reason. **#22 FAIL**: the check grepped stdout for `Grounding: none required`, but the directive says write it *to the notes*. Check was looking in the wrong place; added a `file_regex` kind that globs the notes directory. |
| 2026-08-11 | **live**, on-disk check | **#22 BLOCKED** | Third and final attempt, per Phase 5's 3-fix cap. Surviving defect, quoted: `file_regex .claude/skills-meta/notes/*.md :: (no file matched glob)`. The notes file was never created. An earlier run reported the cause verbatim — *"Write to the notes file was denied by the permission prompt (`.claude/skills-meta/notes/bullet-points.md` flagged as sensitive)"* — and `--permission-mode acceptEdits` does not lift it. No deny rule exists in user settings, so the likely cause is that Claude Code protects its own `.claude/` tree from agent writes. **Not tuned away and not closed.** See the open question in `notes/skill-builder.md`. |
| 2026-08-14 | trigger-review | 27/27 **trigger judgments only** | Added #23–27 for the retrospective upgrade. #23–26 open with build/make/create/improve *a skill* and fire on the existing anchors; #27 does not fire — the description is byte-identical and carries none of the new observability vocabulary, so "add observability to my FastAPI service" has nothing to latch onto and "Do NOT use for normal coding work" covers it. **The behavior half of #23–26 is NOT reported as passing:** trigger review cannot reach a purpose-confirmation, an observability answer, or a field-name proof. Those need a live multi-turn run past the Phase 0 gate, still blocked by the `.claude/` write guard — same blocker as #22. |
| 2026-08-16 | **not run** | — | Cases #32–35 added for the v0.3 transcript-learning upgrade, written before the edits per the refinement loop. **No result claimed.** #28–31 from the v2 visit are also still unrun — they were never entered in this table, which is corrected here. The live path remains blocked by the `.claude/` write guard (#22); #35 is the only one of the four reachable by a description-only trigger review. |
