# skill-builder improvements — **v2**

**Version:** 2 · **Written:** 2026-08-15 · **Supersedes nothing.**
v1 (`skill-builder-improvements.md`) covered *correctness* mistakes — wrong measurements, unproven
field names, checks testing the wrong branch. **v2 covers cost.** The v1 items still stand; this
document is about a different failure: a process that is right in every step and still spends far
more than the result is worth.

**Not a build record. Carries no `PHASE:` line — the resume procedure must skip it.**

**How to use this:** hand it to a fresh session with the instruction *"apply v2 to
`.claude/skills/skill-builder/`"*. Part 4 is the actionable edit list; Parts 1–3 are the evidence
behind it. Part 5 holds the decisions that are the user's, not the next session's.

---

## Part 0 — The headline numbers

All measured on 2026-08-15 from `.claude/skills-meta/`, not recalled.

| Measure | Value |
|---|---|
| Live CLI trials spent on skill 7 (`no-api-series-acquisition`) | **≈ 44** |
| Of those, trials that produced **no usable result** (timeouts, kills, lost runs) | **≈ 16 — about one third** |
| Result-table rows, skill 7 | **16** |
| Result-table rows, median of skills 1–6 | **9** |
| **Outcome of skill 7 after all of it** | **a measured no-op on both halves** |
| `notes/researcher-agent-skills.md` | **226 KB / 2,890 lines**, one file for 7 skills |
| Its line 1 — the resume marker meant to be scanned first | **1,068 characters** |
| Skills whose `references/` were ever tested against base-model knowledge | **1 of 9** (skill 7 — and it **lost**) |

**The single most expensive fact in this table:** skill 7 was built completely — 4 files, 15 eval
cases, ~44 trials — and *then* measured to be unnecessary. The process paid full price for the
build and *afterwards* discovered it should not have started.

---

## Part 1 — Token guardrails, ranked by what they would have saved

### G1. Ablate BEFORE building, not after. *(Highest value by a wide margin.)*

**What the process says now.** Phase 1's No-op root node: *"would the base model already do this
without the skill? **Reason through 2 example prompts** to test your claim."*

**Why that fails.** Reasoning is not measuring, and I got it wrong in *both directions*. I predicted
the fetch half was a no-op and the disprove half carried the skill's value. Measured: the fetch half
was a no-op (3/3 unaided) **and** the disprove half was too — with the unaided model producing a
*better* answer than the reference file built to serve it, finding the true source (IMF *GFSR*
Oct 2008 Box 1.5) that my 169-line hand-built atlas never found.

A confident prediction about base-model capability is worth roughly nothing. It is a guess about a
system that can simply be *run*.

**The fix.** Phase 1 gets a mandatory **pre-build ablation gate**:

> Pick the 2 prompts that best represent the skill's core job. Run each **once**, with no skill
> loaded, using `run_evals.py --ablation` against a scratch case file. If the base model already
> produces an acceptable answer to both, **stop and recommend not building.** Write the transcripts
> into the notes as the evidence.

**Cost:** 2 CLI runs. **Would have saved this session:** the entire build of skill 7.

This also *replaces* most of the end-of-build ablation, which is where the tokens actually went.

---

### G2. Ban circular ablation checks — they manufacture false value

Three of skill 7's strongest-looking "the skill beats the base model" results were **arithmetic, not
evidence**:

| Check | Why it cannot fail |
|---|---|
| `file_exists data_provenance/sources.jsonl` | the ledger is an artifact **the skill defines**; nothing else writes it |
| `regex 'UNANSWERED'` | `UNANSWERED` is a **token this skill invents** |
| `file_regex '"gap_kind": ...'` | field names from **this skill's own contract** |

An unaided model scores 0/3 on all three by construction. That is not a measurement of value.

**The fix.** Every case gets an explicit flag:

```json
"ablation_meaningful": true | false
```

`false` where the check asserts the skill's own vocabulary or artifacts. **Only
`ablation_meaningful: true` cases may be cited as evidence that a skill earns its keep.** An
ablation report that omits this distinction is not a valid ablation.

The real test is whether the skill asserts something true about the **world** — a URL, a value, a
refusal to act on a protected file — that the base model gets wrong.

---

### G3. Declare a trial budget alongside the pass threshold

`eval-guide.md` already requires the pass threshold in writing before the first run. That rule works
and caught a real result. It has no cost counterpart, so measurement is unbounded.

**The fix.** The same pre-run block must also declare:

```
Trial budget: N live CLI runs total. Ablation: M runs, on cases [ids].
Exceeding the budget requires the user's approval, not the builder's judgement.
```

Suggested defaults: **≤ 20 trials** for a normal skill, **≤ 6 of them ablation**. Skill 7 spent
~44 with no ceiling and no point at which anything forced a stop-and-ask.

---

### G4. Tiered `pass^k` — stop paying pass^3 everywhere

Current rule treats all contract cases alike, so each costs 3 runs minimum, and a flaky heavy case
costs many more. Skill 7's case 12 alone consumed ~9 trials.

**The fix.**

| Case class | Trials |
|---|---|
| **The one gate case** (the case that, failing, withholds the skill) | `pass^3` |
| All other contract cases | `pass^1`, escalate to `pass^3` **only** on a failure |
| trigger-positive / trigger-negative | `pass^1`; trigger review first, live only if the review is ambiguous |

Skill 7's D57 gate (case 13) deserved its 3 trials. Case 12 did not need nine.

---

### G5. Stop paying twice for environment failures

**≈ 16 of ~44 trials returned nothing.** Causes, in the order I discovered them:

1. **Timeouts recorded as failures.** Case 13 scored `0/2` at `--timeout 300` purely because the
   runs never finished. Recorded correctly as VOID — but they were paid for.
2. **`| tee` does not protect a run killed mid-case.** It flushes only when a case *completes*. I
   adopted it as the fix after the first loss and it failed twice more.
3. **Background kills — cause still UNKNOWN.** I published two confident explanations and **both
   were false**: first `tee`, then "runs overran the 600 s background cap". The second looked strong
   (720 s and 900 s runs died, 300–540 s runs lived) and was falsified by two 420 s runs inside a
   570 s cap dying anyway; workspace setup was then measured at **0.7 s**, closing that escape.
   *Foreground runs never died.*

**The fix.**
- **Calibrate before batching:** run any new heavy case **once** to learn its real duration, then set
  the timeout. Never guess a timeout and multiply it by a trial count.
- **Heavy cases (network + edit + write) run in the FOREGROUND.** One trial per invocation.
- **A timeout is a VOID, never a data point**, and a void must be re-run at a higher timeout before
  any conclusion is drawn from that case.
- Record the unexplained background kills as an open defect (Part 5), not as a solved problem.

---

### G6. A reference file must beat the base model, or it must not exist

`references/source-atlas.md` cost an entire grounding phase of live fetching, PDF extraction and
byte-counting — 169 lines of hand-verified fact. On the exact question it was built for, the
**unaided model beat it**: it found the true source the atlas missed, produced a sharper disproof,
and caught a caveat (Gorton & Metrick excludes US treasuries) that *undercuts the atlas's own
recommendation*.

Progressive disclosure via `references/` is currently treated as free. It is not: it is the largest
authoring cost in the process and, on the one occasion it was tested, it was negative value.

**The fix — new ship-checklist item:**

> For each `references/*.md`, name the one question it exists to answer, and confirm that question
> was **put to the base model without the reference** and answered worse. An untested reference file
> is a **carried assumption**, and must be recorded as one.

---

### G7. Notes hygiene — the resume file is now a liability

One file, `researcher-agent-skills.md`, holds all 7 skills: **226 KB / 2,890 lines**. The resume
procedure opens it. Its line 1 — the marker meant to be scanned instantly — is **1,068 characters**,
an essay that has absorbed the "what remains" list for every phase.

**The fix.**
- **One notes file per skill.** `notes/<skill-name>.md`. The shared file becomes an index only.
- **The `PHASE:` line is capped at ~200 characters:** phase number, skill name, and the single next
  action. Everything else goes in the body under `## Open frontier`.
- **Append-with-a-budget:** if a notes file passes ~500 lines, the next append summarises and
  replaces older sections rather than adding to them.

---

## Part 2 — Defects found in the process itself

### D1. The eval harness reported the wrong trial *(found and fixed 2026-08-15)*

`run_evals.py` printed `results[0]`'s notes on any non-PASS verdict. On a **FLAKY** verdict trial 0
is usually the trial that *passed* — so the output showed a full column of `ok` lines and **never
displayed why the other trial failed**, making a timeout indistinguishable from a real contract miss.

This affected **every skill ever measured with this harness**, not just skill 7. It directly caused a
false record: I wrote "the third trial timed out — environment, not behaviour" as an observation when
I could not possibly have observed it.

**Fixed:** every failing trial now prints its own notes, labelled by trial index.
**Remaining action for the next session:** re-read the result tables of skills 1–6 for any FLAKY row
whose stated cause was inferred rather than displayed. Those causes are unreliable.

### D2. Measurement asymmetry — the library has no comparably-tested skill

Skill 7 got a per-half ablation, a pre-declared threshold, and transcripts read line by line.
**Skills 1–6 never got any of it.** So the one skill measured to a real standard is the one found
wanting, while six that were never held to that standard are trusted.

**This is the most important structural item in the document.** Whatever bar v2 sets must be applied
**retroactively** to skills 1–6, or the library's quality signal is meaningless. Under G1+G2 that is
cheap: 2 unaided prompts per skill ≈ 12 runs total.

### D3. The build continued after the stop condition was already knowable

Phase 0/On-failure says: *"base-model no-op → recommend NOT building."* The condition was true from
the start and was only *detected* at the end, because nothing measured it early. The process has a
correct stop rule wired to a detector that fires too late. G1 is the repair.

---

## Part 3 — What NOT to strip (these earned their cost)

A document about overkill will tempt the next session to cut broadly. These items were **cheap and
caught real defects** — keep them.

| Practice | Cost | What it caught |
|---|---|---|
| **Trigger review** — judging cases from the description alone | **0 CLI runs** | A real description gap (skill 7 case 5 matched no trigger phrase). Best value-per-token in the whole process |
| **Pre-declared pass threshold** | 0 | Made the retirement finding un-rationalisable after the fact |
| **Ship checklist item 8** (mechanisms beyond the horizon must be absent) | 0 | A real no-op `Persistence:` paragraph, deleted |
| **Branch-naming on every case** (v1 item L) | 0 | Prevented recurrence of the dominant 2026-08-14 defect |
| **Pruning pass** (duplication / sediment / no-ops) | 0 | Consistently removes real material |
| **Defend-or-yield, objections written into the notes** | 0 | The record of the override is the only reason this document can be honest |

**The pattern:** every zero-CLI practice paid off; the cost lives almost entirely in **live trials
and reference authoring**. Cut there, not here.

---

## Part 4 — Concrete edits for the next session

Ordered by value. File paths relative to `.claude/skills/skill-builder/`.

1. **`SKILL.md` Phase 1 → replace the No-op root node** with the **pre-build ablation gate** (G1).
   Change *"reason through 2 example prompts"* to *"run 2 prompts unaided and paste the results"*.
   Add explicitly: **this gate runs before any file is written.**
2. **`references/eval-guide.md` → add `ablation_meaningful`** (G2), with the rule that only
   meaningful cases may be cited as evidence of value, and the three circular examples above.
3. **`references/eval-guide.md` → add the trial budget** to the pre-run declaration block (G3), and
   the **tiered `pass^k` table** (G4).
4. **`references/eval-guide.md` → add the void/timeout protocol** (G5): calibrate once, foreground
   for heavy cases, one trial per invocation, timeouts are VOID and must be re-run.
5. **`references/skill-template.md` ship checklist → add "every reference file beat the base
   model"** (G6), and **"no unsourced number"** if v1 item 6 was never applied.
6. **`SKILL.md` rule 6 + Phase 6 → notes hygiene** (G7): one file per skill, `PHASE:` line ≤ 200
   chars, 500-line append budget.
7. **`scripts/run_evals.py`** — the `results[0]` fix is **already applied**. Add a one-line
   self-test so it cannot regress.
8. **Retro-ablate skills 1–6** (D2) under G1+G2 and record the results in each skill's eval file.

---

## Part 5 — Decisions that are the user's, not the next session's

1. **Skill 7 ships despite a measured no-op.** The user reviewed the retirement recommendation and
   chose to ship. My objection is on record in `researcher-agent-skills.md`: the two behaviours that
   distinguish it from the base model (the ledger, the `UNANSWERED` refusal) are both **circular by
   G2's own definition**. The next session must **not** silently re-open this.
2. **Does the G6 reference-file rule apply retroactively?** Applying it could delete
   `source-atlas.md`, which contains genuinely measured facts (FSB structure, live OFR endpoints, the
   ICMA zero-hit disproof, the Singh 403s) even though it lost as *reasoning*. My recommendation:
   **demote rather than delete** — keep it as a dated data manifest, stop treating it as guidance.
3. **How far does retro-ablation go?** Cheap under G1 (~12 runs), but any skill it condemns raises
   the same ship-or-retire question the user just answered once.

---

## Part 6 — Unresolved

- **Background eval runs are killed with no output, cause unknown.** Two published explanations were
  both false. Established: foreground runs never died; the kills clustered on repeated re-runs of the
  heaviest case; workspace setup is 0.7 s and is not the cause. **Do not publish a third explanation
  without evidence.**
- **Whether the unaided model invents a target from a bare "Repair the source."** — attempted 3×,
  killed every time. **Unmeasured, not measured-and-clear.** It is the one remaining non-circular
  safety question about skill 7.
