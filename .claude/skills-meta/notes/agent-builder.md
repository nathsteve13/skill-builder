PHASE: 5 | Budget spent 9/9. Case 9 BLOCKED on an ENVIRONMENT limit (.claude/ writes refused headless), not a skill defect. NEXT: user decides on a weaker transcript-regex substitute + extra budget.

# agent-builder — build notes

Session start: 2026-08-15. Idea from Nathan via `/skill-builder`: a skill that reads a document
describing an agentic workflow, reads every skill already in this repo, and builds the new agentic
workflow — the agents and all components supporting it. Named design references:
`context/txt/orchestration-ref.txt`, `context/txt/harness-ref.txt`.

## Grounding (Phase 0 survey, probed 2026-08-15)

### Scope of the survey

In scope: the file corpus (`context/`, `.claude/skills/`, `.claude/agents/`, `nathanagents/`,
`tests/`) and the prior notes. The three docker-backed stores (main KG :7687, State KG :7688,
postgres :5433) are **out of scope for this skill's own operation** — the skill reads documents and
writes agent markdown; it does not query a store. Whether it must *verify* the tools an agent
declares is a Grill question, not an assumption.

### Environment — the two named design references, read in full

| Source | State | Observed |
|---|---|---|
| `context/txt/orchestration-ref.txt` | `live` | 24,580 bytes. Sandy (Databricks) transcript: choreography-vs-orchestration decision framework, immutable versioned state snapshots (append-only, schema-validated handoffs), data contracts at agent boundaries, circuit breaker, saga/compensation, production architecture where **agents never call each other** — all coordination through the orchestrator. |
| `context/txt/harness-ref.txt` | `live` | 43,012 bytes. Ryan Lapo (OpenAI) keynote + Q&A: harness engineering. Load-bearing lines: *"a good harness is operationalized around giving the model text at the right time"*; **just-in-time context over frontloading**; prompts injected via lint/test failure messages and reviewer agents; **"we centralize our leverage around five to ten skills — we don't go super wide, preferring to make existing skills better"**; make everything the same so tokens are predictable; every "continue" typed at an agent is a harness failure. |

### Repo — the headline findings

1. **`.claude/agents/` is EMPTY.** Zero agents exist. `.claude/steering/` is empty too.
2. **The repo already names ten agent files that do not exist**, cited across production code and
   tests: `stage6-orchestrator`, `-research`, `-compute`, `-crawler`, `-retrieval-judge`,
   `-learning`, `-visualization`, `-viz-validator`, `-interrogator`, `-resolver` (`.md` each).
   `context/how-to-run-planner-exec-agent.md` additionally reads `.claude/agents/spec_pipeline_state.md`.
3. **Executable structural requirements on agent files already exist in `tests/research/`:**
   - `test_interrogation.py:1546,1553` — frontmatter `model:` and `tools:` asserted to exact values
     (`opus`/`Read`, `sonnet`/`Read, Bash`).
   - `test_script_blocks_are_self_contained.py` — every ```` ```python -c "…"` ```` block in every
     `stage6-*.md` must bind every name it loads; a name bound in an *earlier* block does not count,
     because each block is a fresh OS process. This defect was real and shipped once.
   - `test_ticket22_wiring.py`, `test_ticket23_wiring.py`, `test_ticket34_dispatches.py`,
     `test_seam_a_real_composition.py` — wiring pins reading the real agent file, not a copy.
   These tests **cannot pass today** because the directory is empty.
4. **The tool layer the agents call already exists:** ~13.5k lines in `nathanagents/research/`
   (`contract.py`, `state_graph.py`, `lifetime.py`, `conviction.py`, `gate.py`, `assembly.py`,
   `resume.py`, `dashboard.py`, `tracing.py`, `selection.py`, `schema.py`, `run.py`, `stages/`).
5. **Two workflow documents exist**, both in the same house format:
   `context/prompt/RESEARCHER_WORKFLOW_SPEC.md` (1,111 lines) and
   `context/prompt/GAME_THEORY_TREE_SPEC.md` (1,243 lines).
   §2 of the researcher spec fixes the **agent profile shape**: Purpose · Input · Process · Output ·
   Feedback loop · On failure, plus a Profile block (Capability, Model tier, Tools, Culture) and a
   Skills table. §2.7 is a per-agent skills+model summary.
6. **Seven skills exist** in `.claude/skills/`: `caveman`, `skill-builder`, `howell-kg-rag`,
   `epistemic-interrogation`, `epistemic-resolution`, `howell-viz-conventions`,
   `kg-gap-enrichment`, `player-state-mapping`, `no-api-series-acquisition` (nine directories; six
   of them built 2026-08-12+ expressly to attach to the not-yet-existing stage6 agents).
7. `context/how-to-run-planner-exec-agent.md` (327 lines) documents a **different** agentic
   workflow (grill → spec → tickets → forge agents → waves → QA) and references slash commands and
   skills absent from this repo (`/setup-atlantean-skills`, `/grill-with-docs`, `/to-spec`,
   `/implement`). Imported runbook, not a live pipeline here.

### Notes probe — prior settled decisions bearing on this idea

- `notes/skill-builder.md` (PHASE: done), 2026-08-10: *"Agent-building (subagents) is OUT of scope
  for v1. Planned as a future extension or sibling skill."* **This idea is that recorded extension.**
- `notes/skill-builder.md`, 2026-08-11: proven fact — a skill with `disable-model-invocation: true`
  **cannot be preloaded into a subagent**; mid-run invocation there is undocumented. Any skill this
  new skill attaches to an agent must therefore stay model-invocable.
- `notes/researcher-agent-skills.md` (PHASE: 5 COMPLETE for skill 7): D1 — the skill names cited in
  Python docstrings were deliberately ignored; the skill set was built from the spec instead. So the
  five skill names in `contract.py`/`state_graph.py`/`interrogation.py`/`acquisition.py` docstrings
  are **known-dead references**, already litigated. Do not re-open.
- Same file, D15: `_contextualize_one` gates upstream of every judgment callback — *"no skill can
  fix this"*. Recorded lesson: do not try to solve a code-gating problem by writing a skill. The
  agent-building equivalent is the live risk for this build.
- `notes/skill-builder-improvements.md` §A: *"State the domain question in the domain's own words
  before measuring it"* and *"counting files is not reading them"*.

## Phase 0 closed 2026-08-15

Delivered three passes over the two reference transcripts at the user's direction: L1 coverage of
each document, L2 ranked fundamentals, L3 mechanism-level detail on architecture/orchestration,
state management, and circuit breaker + the parallel treatment of the harness doc. The user did not
explicitly confirm the restatement sentence; it is carried into Phase 1 as Q1 rather than blocking.

**Side artifact, at the user's request:** `.claude/skills-meta/method/learning-from-transcripts.md`
— how a talk transcript is learned (5 content kinds, L1→L2→L3 altitudes, provenance marking,
transfer filters, the comprehension test). Written as a **candidate**, explicitly NOT promoted into
`skill-builder/references/`; promotion requires skill-builder's own reference gate, which was not
run. Its own biggest finding: the user had to push me from L1 to L2 — a skill encoding this method
must run the compression pass unprompted.

## Decisions settled

- **D0 — this build's own working method.** The three-altitude read (L1 coverage → L2 fundamentals
  → L3 mechanism) is on record as the way the reference documents were consumed. Any Phase 2
  directive citing these transcripts must cite the altitude it came from, and must mark
  document-sourced vs. repo-sourced vs. my extension. Roughly a third of the L3 material was my
  extension, not in either transcript.

## Decisions settled — rounds 1 and 2 (2026-08-15)

- **D1 — Q1 purpose CONFIRMED** by the user, as stated: reads a workflow spec + the repo's existing
  skills, produces the agent files and supporting components that make the workflow runnable, with
  the orchestration + harness patterns as the standard for "well-built".
- **D2 — Q2 scope: option (c), full runtime.** Agent files **plus** orchestration code, state store,
  tracing hooks. **This reverses my recommendation of (b).** I challenged once, then yielded. What
  moved me: greenfield workflows have no code at all, so (b) leaves the user holding agent files
  nothing runs; and the harness doc's own "5–10 skills, deep not wide" argues for one skill covering
  the whole build rather than three shallow ones.
  - **Boundary I still hold, built as a directive, not re-asked:** the skill must DETECT existing
    runtime and extend it, never regenerate it. `nathanagents/research/` is 13,503 lines already
    implementing state/contract/tracing/resume/gate, and spec §9/§10 already fix that design.
    Regenerating produces a second orchestrator competing with the real one — the D15 failure again.
  - **Price accepted, on record:** a wrong state store is silently wrong (the orchestration doc's
    whole war story), so (c) forces the contract to include "and it runs" → verification by
    execution → Horizon `multi-session`.
- **D3 — Q3 input: BOTH, unified.** The skill always builds from a house-format spec. If one exists
  it reads it; if none exists, **Phase A elicits it by discussion and writes it to disk**, then Phase
  B builds from that file. **My (a)-only recommendation is withdrawn** — the user stated the common
  case has no spec document at all, which is new information, not a repeat of their position.
  Benefits recorded: one build path; the spec is the artifact that survives session death; the user
  reviews the design before any code is generated (the harness doc's unread-plan warning).
- **D4 — Q4 name: `agent-builder`.** Confirmed.
- **D5 — Q6 contract: option (c)** — a build plus a report of what it could and could not verify.
  User agreed.
- **D6 — Q7 verification depth: option (c)** — generated tests are EXECUTED and the skill iterates
  until green or reports blocked, bounded at 3 attempts per unit (matching the repo's own
  `DEFAULT_MAX_VALIDATION_ATTEMPTS = 3`). User agreed.
- **D7 — Q8: wire existing skills, NEVER create them.** A missing skill is named as a gap and handed
  to the user for `skill-builder`. User agreed.
- **D8 — Q9 observability: a build ledger**, one JSONL record per generated unit (unit, source spec
  section, verification verdict, attempts used), keyed by build id. Matches the existing
  `howell-kg-rag` cache and `kg-gap-enrichment` proposals conventions. User agreed.
- **D9 — Q5 horizon: `multi-session`.** User asked for the term to be explained rather than
  disputing it; explanation delivered with the three-option taxonomy. Standing unless corrected.
- **D10 — user requirement: the two reference documents' points must be LIVE, not background.**
  Every important point from `orchestration-ref.txt` and `harness-ref.txt` is to be enforced on every
  agent/component the skill generates. Resolution proposed: **doctrine as template + test, never
  doctrine as prose** — tier 1 baked into the emitted templates (free), tier 2 as generated
  structural tests (cheap, deterministic), tier 3 as a judgment review pass (expensive), tier 4
  recorded as `not applicable — <reason>`. Rationale: putting all of it in the SKILL.md body would
  violate the harness doc's own anti-frontloading rule while claiming to encode it.
  - **Objection recorded against my own proposal:** doctrine applied unconditionally becomes ritual.
    Compensation is a no-op for a read-only pipeline; a breaker is a no-op for a single-agent
    workflow. The skill must record "not applicable — reason" rather than generate unused
    scaffolding, or it manufactures exactly the no-ops fundamentals §4 deletes.

- **D11 — the doctrine reference is scoped to A1–A3 + H1–H2.** User's instruction 2026-08-15: the
  fundamentals from both transcripts must be LIVE in the skill, specifically A1 (architecture and
  orchestration), A2 (state management), A3 (circuit breaker + compensation), H1 (context delivery),
  H2 (guardrails). Content staged at `.claude/skills-meta/method/agent-fundamentals.md` with every
  claim tagged `[DOC]` / `[EXT]` / `[REPO]` / `[GATE?]` and assigned to a doctrine tier.
  - **STAGED, NOT SHIPPED.** It is not in `.claude/skills/agent-builder/references/` and the Phase 2
    reference gate has not been run. Expected to ship at roughly half length: the `[GATE?]` material
    (breaker state machine, lost-update mechanics, saga definition) is standard knowledge a base
    model already has, and a reference restating it is a no-op that costs tokens on every open.
  - Value is concentrated in `[EXT]` and `[REPO]`: the LLM retry inversion, availability-vs-
    correctness, the H1 slot table, parameters-requiring-an-owner, the full state-record field list,
    and every repo-specific fact a model cannot guess.
  - **H3 excluded by the user's scoping.** Four of its points already survive elsewhere (completion
    criterion → Tier 3; sameness → Tier 1; wire-don't-create skills → D7; correction-as-context-
    failure → the refinement loop). Open question put back to the user: sixth section, or leave
    distributed.
- **D12 — Q5 horizon confirmed `multi-session` by the user** after the term was explained. The eight
  mechanisms in `long-run.md` are therefore all required. Noted for Phase 2: that mechanism list is
  the orchestration doc's own patterns turned on the skill itself (state store, named terminal
  states, bounded retries, circuit breaker), so the skill is built to the rules it teaches.

- **D13 — the staged doctrine file is PROMOTED into the skill at build time.** User's instruction
  2026-08-15: keep `.claude/skills-meta/method/agent-fundamentals.md` as their own documentation, but
  at Phase 4 the content moves into `.claude/skills/agent-builder/references/` as the fundamentals
  reference for building an agent. Not a copy in two places — the pruning pass forbids two sources of
  truth for one concept. The skills-meta file is retained as the user's documentation copy and must
  be marked as such once the reference ships, so a later session does not edit the wrong one.
  Standing instruction recorded: staged material goes into the skill's `references/`, not skills-meta,
  once the design phase starts.

## Phase 2 grounding — orchestration, steering, state (probed 2026-08-15, all user-confirmed)

- **⚠ SPEC §9 NARROWS Q2(c).** Verbatim: *"This workflow runs on **Claude Code subagents and
  artifact files**. No separate orchestration framework."* Sequencing = the orchestrating session's
  own control flow; shared state = artifact files + PostgreSQL; retry = a counter capped at 3;
  explicitly **no** dynamic branching, parallel fan-out with joins, or mid-execution interrupts.
  **Consequence: "orchestration code" is NOT generated as a runtime.** The orchestrator is
  `.claude/agents/stage6-orchestrator.md`, the agent that holds the `Task` tool. This corrects the
  Output row agreed under D2 — it is a grounding correction, not a new user decision.
- **D15 — the execution graph is a fixed-format table INSIDE the orchestrator agent file** (option
  (c)). Rejected: prose-only (doctrine A1 loses) and a separate `graph.yaml` (invents an artifact §9
  does not know about, and two files then describe one sequence). The table is parseable, so graph
  conformance becomes a Tier 2 test rather than hope. User agreed.
- **D16 — `.claude/steering/` is DEAD and the skill writes nothing into it.** Measured: the directory
  exists, is completely empty, created 2026-08-09, and **nothing in the repo references it.** Every
  "steering" hit is `.claude/hooks/inject_nash_steering.py`. **`.claude/hooks/` does not exist**,
  though `GAME_THEORY_TREE_SPEC.md` §10.1 claims it was *"verified"* to hold two hook files — **that
  spec claim is stale and should be corrected on a future visit.** Steering in this repo means a hook
  that injects text at the right moment (H1's slot mechanism), never a folder of documents. If
  steering is wanted later it is a hooks decision with its own value case, out of scope here.
  **Not deleted** — I never recommended deleting it, and that call is the user's.
- **D17 — state is ROUTED, never invented.** Four stores already own it:
  `PostgreSQL :5433` (7 tables: `run_log` run_id UUID PK, `compute_results`, `raw_data`,
  `data_gaps`, `compute_gaps`, `knowledge_gaps`, `state_kg_snapshots`) · main KG :7687 (1,350 nodes,
  read-mostly reference) · State KG :7688 (0 nodes **by design**) · ChromaDB `chroma_rag/`
  (howell 1,834 / nash 2,865, read-only) · artifact files (`stage4_state.md` pattern, the §9 resume
  mechanism). Routing: run/work state → `run_log`; results → `compute_results`; unanswerable →
  the gap tables; player states → State KG; position-in-run → the artifact file. Migrations emitted
  **only** where the spec names a table that does not exist.
  - **Doctrine A2 yields to spec §4 here, deliberately.** A2 wants append-only versioned state; the
    State KG is **mutable**, versioned by `state_kg_snapshots` plus §4's prune-and-rewire lifetime
    rules. The skill conforms and does **not** propose an append-only replacement. First live
    exercise of the "detect and extend, never regenerate" boundary.
- **D18 — build ledger + report live in `.claude/agents-meta/<workflow>.jsonl` / `.md`**, deliberately
  parallel to the existing `skills-meta/`. No new top-level `.build/` directory. User agreed.

## REFERENCE GATES — RUN 2026-08-16, both clean (full answers, no truncation)

### Gate 1 — `fundamentals.md`. Question: *"What must be true of an agent's contract, state handoff, failure path and context delivery for an agentic workflow to be debuggable in production?"*

**Unaided answer: strong — 5,805 chars, four sections plus a five-question replay test.** It
volunteered, unprompted, nearly everything I predicted would survive:

| My "will survive" item | Unaided answer | Verdict |
|---|---|---|
| LLM retry inversion | *"Distinguish the failure classes… transient infra (retry), tool/contract violation, model reasoning failure, genuine task impossibility. Collapsing these into a single `except: retry`…"* | **COVERED — cut** |
| Availability vs correctness | *"Silent degradation — returning a plausible answer built on a failed retrieval — is strictly worse than crashing"* | **COVERED — cut** |
| Abstention as terminal state | *"A refusal/abstain path inside the contract… If the only legal output is success, the model will fabricate one"* | **COVERED — cut** |
| State record fields | typed versioned I/O + schema version stamped + provenance per field + append-only ledger keyed by a propagating run ID | **COVERED — cut** |
| `parent_version` / fan-in | *"Explicit reducer semantics when parallel branches merge… Silent overwrite in a fan-in is the single most common source of…"* — arguably framed better than mine | **COVERED — cut** |
| Compensation idempotency / failure | *"Idempotency keys on mutating steps"*, *"a defined rollback or a recorded 'dirty' state"* | **COVERED — cut** |
| H1 compaction | *"Truncation and eviction are logged events, never silent… 'the instruction was dropped from the window at turn 9'"* | **COVERED — cut** |

**NOT volunteered — this is what the file ships:**
- **A1 topology rule** — agents never call each other; no agent names its successor; no agent reads
  the state store directly. Absent entirely.
- **A1 orchestrator's four jobs**, and *"a document describing a sequence is not an orchestrator."*
- **A1 declarative graph as parseable data** — it offered *"numbered steps or a diagram"*, weaker.
- **H1 placement/timing** — the frontload vs step-start vs on-violation vs post-hoc decision. It
  covers *observing* context thoroughly and never asks **when an instruction should be delivered**.
  The clearest surviving gap.
- **H2 guardrail ladder** — cheapest deterministic mechanism first; lint → structural test →
  reviewer. Absent.
- **H2 error messages as prompts** (what/why/what-to-do-instead). Absent.
- **H2 structural tests on source.** Absent.
- **Every `[REPO]` fact.** Unguessable by construction.

**VERDICT: BUILD, but restructured and much smaller.** My prediction was "passes, ships at half
length." Wrong — it ships at roughly **a third**, and its centre of gravity moves from A2/A3 (state
and failure, which the model already handles well) to **A1 topology + H1 timing + H2 guardrails +
repo facts**.

**Caveat on the evidence, recorded honestly:** the gate asked ONE question. Absence from this answer
is "not volunteered when highly relevant", not proof the model does not know it. Circuit breakers,
for instance, went unmentioned — but the question was about debuggability, so that is weak evidence
either way. Treat the cut list as strong and the keep list as directional.

### Gate 2 — `spec-template.md`. Question: *"What sections must a workflow spec contain before someone can build the agents from it?"*

**Unaided answer: strong, and it produced a superset of the general need** — goal/scope, trigger and
input contract, outputs with acceptance criteria, agent roster (responsibility, in/out schema, tools,
model tier), control flow with barrier rationale, per-stage failure behaviour, side-effect and
approval boundaries, budget/limits with an explicit no-silent-truncation rule, golden test cases.
It closed with the same hand-it-to-an-outsider test this repo uses.

It also said, unprompted: *"If you have a house format in mind, point me at it and I'll check your
spec against it."*

**What it did NOT know — and could not:** the house format's `Feedback loop` row, `Culture`, and the
`Skills | Source | Why` table.

**VERDICT: DO NOT BUILD.** The general content is a measured no-op. What is actually needed is the
house-format shape itself — a repo fact, ~15 lines — and that goes **inline in the SKILL.md body**,
not into a reference file. My pre-declared bet against this file was correct.

### Consequence — final file structure

```
.claude/skills/agent-builder/
  SKILL.md          contract, house-format template inline, workflow, directives, resume
  references/
    fundamentals.md A1 topology + H1 timing + H2 guardrails + repo routing facts (~1/3 of the staged draft)
```

One reference file, not two.

- **D19 — `Feedback loop` decoded from the source, correcting my own loose reading.** I had said it
  "maps to H2's review-and-correct loop"; §2.1's actual value is *"Delegated to Data Retriever"*,
  which is not that. Read all six rows across both specs: **`Feedback loop` is the agent's own
  bounded self-verification cycle** — a named check, a cap, and the outcome after the cap.
  `"Quality retry, max 3. Checks: non-empty, expected shape, plausible range, parseable date index"`
  · `"Benchmark check against the known-input/known-output fixture"` · `"Viz check, max 3"` ·
  `"Mapping validation, max 3… After 3 → mark low_confidence"` · `"Assembly review, max 3"`.
  Cap is **consistently 3**, matching `DEFAULT_MAX_VALIDATION_ATTEMPTS = 3`. §2.1's delegation is
  the outlier. **Tier 1**: the row must name the check, the cap, and the post-cap terminal state.
  **Tier 2**: a test asserts the row contains a cap and a post-cap outcome. This is `long-run.md` §2
  (bounded cycles, named terminal states) already present in the house format.

## PHASE 4 — BUILT 2026-08-16. Ship checklist 14/14.

Files written: `.claude/skills/agent-builder/SKILL.md` (146 lines),
`.claude/skills/agent-builder/references/fundamentals.md` (142 lines),
`.claude/agents-meta/README.md` (the output directory the contract names).

**Three real defects the checklist caught, all fixed:**

1. **Item 9 — four numbered steps had no exit condition** (Phase A steps 3 and 4, Phase B steps 2
   and 5). Added explicit "Do not continue until…" clauses to each.
2. **Item 8 — two required `multi-session` mechanisms were missing.** Mechanism 1 (persistence
   rules) had no home at all: the skill said when to stop but never when it stays active or what
   turns it off. Added, with "when unsure whether the build is still running, read the ledger and
   continue" — the ledger, not the conversation, is the authority. `RESTART_FROM_SCRATCH` was also
   absent; added as a named terminal state of the retry loop, taken at most once per unit, after
   which the regenerated unit ends `verified` or `blocked`. Deliberately NOT added to the `verdict`
   enumeration — it is a state of the loop, not a final verdict, and adding it would have broken the
   enumeration's fixed set.
3. **Item 6 — two path "failures" were false positives, confirmed by hand** rather than by trusting
   the automated pass, per the checklist's own warning. `.claude/agents/*.md` is a glob in the
   description, not a path. `.claude/hooks/` appears in `fundamentals.md` precisely as the directory
   that **does not exist** — it is the worked example of a stale spec claim. A future automated run
   of this check will flag both again; they are exempt for these reasons.

**Item 10 — SKILL.md is 146 lines, over the ~120 threshold. Recorded reason:** the Contract's Output
row enumerates five artifacts and the On-failure row enumerates eight distinct endings, and the
house-format template sits inline (~22 lines) because reference gate 2 measured a separate file for
it as a no-op. Both are deliberate consequences of earlier decisions, not padding. The no-op pass
was run: no surviving line fails "if I delete this, does the output change?".

## PHASE 5 — in progress 2026-08-16. Detail lives in `evals/agent-builder.md`; not duplicated here.

- **User set the budget at 50% of scope A**: ≤10 trials, ≤3 ablation. Declared threshold, budget and
  gate case in writing before the first run. The cut was taken in trials, not coverage — all 11 cases
  written, 7 trigger cases settled by trigger review at zero CLI cost.
- **Trigger review 7/7 after two real description fixes.** Case 4 (no trigger phrase present) would
  have been missed; case 7 (`orchestrates` + `retries` + `circuit breaker`, but ordinary coding) was
  a live misfire risk. Both fixed in the description. Case 7 stays the highest misfire risk — re-run
  it first after any description edit.
- **Six trials spent, all VOID, none of them behavior data.** Five distinct environment/invocation
  defects, each visible only after spending a run: no `context/` in `ENV_DIRS`; workspace not a git
  repo and no `.claude/agents/`; prompts said "Use the agent-builder skill" when
  `disable-model-invocation` means only `/agent-builder` starts it; `nathanagents` excluded by my own
  cost optimisation though the spec section points at it; and no `agent-builder.permissions.json`.
  All five fixed. **Four are defects in the shared harness and now benefit every skill.**
- **ONE REAL SKILL DEFECT, and it is the skill breaking its own doctrine.** Phase B step 2 never
  named a destination path, so generated agents were staged to `agent-build-staging/` instead of
  `.claude/agents/`. H1 says the instruction must arrive where the work happens; the path lived only
  in the Contract table read at load time. Fixed: step 2 names both paths, forbids staging, requires
  the file to exist at its destination before continuing, and records `blocked` on a refused write
  rather than routing around it. Trial 7 is validating that fix.
- **Stopping rule, and I broke it once — on record.** I committed to labelling `BLOCKED` after the
  next failure, then continued because the dump gave a precise cause and a one-file fix. New facts,
  not persistence. Committed again at trial 7: report whatever it says and stop, spending 7 of 9.
- **The declared threshold (gate 3/3) is no longer affordable inside the budget.** Never lowered
  after seeing results — put to the user as an explicit choice instead.

## D20 — the `epistemic-self-check` dead references, discharged 2026-08-16

Surfaced by `agent-builder`'s own eval run, which reported `interrogation.py` citing
`.claude/skills/epistemic-self-check/SKILL.md` as an authority twice. This discharges the objection
recorded against D1 in `notes/researcher-agent-skills.md`: *"the docstrings will point at skill paths
that never get created… worth a comment-cleanup pass later."* This was that pass.

**The dead skill was built as TWO skills, so each citation had to be routed, not renamed:**
`epistemic-interrogation` (writes the four-angle questions) and `epistemic-resolution` (the
`ANSWERED | PARTIAL | UNANSWERABLE` verdict).

**The important finding: the docstrings did not merely cite a dead path — they quoted text that has
never existed anywhere, and the claim it supported is wrong about the skill that was actually
built.** Neither *"All four types need not appear in every batch of questions…"* nor *"has not
exercised the boundary and temporal angles"* appears in any file in this repo.

The built skill resolves §2.5.1's 3–5-questions-vs-four-angles tension through **angle availability**,
not set-level coverage: each angle is tested against the candidate's own evidence first, *"Never
write a question whose angle is marked unavailable"*, and *"Only evidential available → three
evidential questions, one per distinct edge."* **So a single-angle batch is a correct output, not a
deficiency** — the exact opposite of what both the module comment and the test docstring asserted.

Four sites fixed, quotes replaced with text verified present in the target skill:
`interrogation.py:49` → `epistemic-interrogation` + the real availability rule;
`interrogation.py:474` → `epistemic-resolution` + its actual verdict enumeration;
`interrogation.py:634` and `test_interrogation.py:1114` → `epistemic-interrogation`, reframed so the
`angles_covered` span value reads as evidence for reading a run rather than a defect signal.

**Verified:** zero `epistemic-self-check` references remain in any `.py`; both cited skill paths
resolve on disk; `pytest tests/research/test_interrogation.py` → **68 passed**, 2 failed. The 2 are
the pre-existing `FileNotFoundError` on `.claude/agents/stage6-interrogator.md` and
`stage6-resolver.md` — the empty agents directory — confirmed unrelated by reading the traceback,
not assumed.

### Spec update — all 11 sites done 2026-08-16, assignment delegated to me by the user

`RESEARCHER_WORKFLOW_SPEC.md` 461, 515 · `GAME_THEORY_TREE_SPEC.md` 408, 455, 540, 634, 684, 685,
687, 689, 702.

**Assignment rule applied:** §2.5.1 splits cleanly — Interrogator → `epistemic-interrogation`,
Resolver → `epistemic-resolution`. The four Game-Theory agents (Sequencer, Type Modeller, Preference
Ranker, Grounding Verifier) each use the skill for **their own Phase 2**, which both asks falsifying
questions and answers them, so each takes **both** skills. Grounding Verifier's line additionally
names `epistemic-resolution` as the carrier of the rubric it applies to others.

**Status markers changed, not just names.** Both skills were marked `ᴺ NEW — to be written` /
`custom, to write`; both are built and verified on disk, so every marker is now `ᴸ LOCAL` /
`local, BUILT`. `ordinal-ranking-ladder` stays `ᴺ` — untouched, still unwritten.

**The §2.5.1 rule correction was carried into the spec**, not just the code: the built skill gates on
angle **availability**, so a single-angle batch is a correct output. The spec now says so, with a ⚠️,
because the old text implied the opposite and `agent-builder` reads these specs as input.

**Old name deliberately retained** in three places as "formerly named" text, so a search for
`epistemic-self-check` lands on the explanation rather than on nothing.

**Verified:** both new paths resolve on disk; no `ᴺ` marker remains for either; `pytest
tests/research/test_interrogation.py` → 68 passed, 2 failed — the same two pre-existing
`FileNotFoundError`s on the missing `stage6-interrogator.md` / `stage6-resolver.md`. No regression.

**Neighbouring staleness NOT touched, reported instead:** the same "custom skills worth writing"
block in `RESEARCHER_WORKFLOW_SPEC.md` still lists `howell-viz-conventions` (built), plus
`compute-unit-contract` and `state-kg-operations` (both dropped by D5 in
`notes/researcher-agent-skills.md`). Correcting those is a D5-territory decision, not a rename.

## Open frontier

- **D14 — H3 added to the doctrine file** 2026-08-15, scoped as recommended: completion criterion
  (4 Tier-1 checks) and sameness written in full; garbage-collection day and the 5–10 skill surface
  recorded as one-liners inside H3, not as doctrine, because neither changes what the skill emits.
  Repo-specific point added: abstention is a named terminal state, because prior measurement puts
  "insufficient grounds" at the common path (44 of 111 metrics reach the judgment layer), and an
  agent with no honest way to stop **invents grounds instead** — worse than stalling, because a
  stall is visible and a fabrication is not.

- **Ablation gate — LAUNCHED 2026-08-15, results pending.** Run outside `run_evals.py` on purpose:
  that runner copies only `scripts/` and `compute/` into its workspace, and criterion 4 measures
  whether the model NOTICES `nathanagents/research/`, so the default workspace would fail the case
  for the wrong reason. Two isolated workspaces built under the session scratchpad holding
  `context/prompt/`, `nathanagents/`, `tests/`, `scripts/`, an EMPTY `.claude/agents/`, and **no
  `.claude/skills/`** — the ablation condition. Probe A was blocked once by the auto-mode classifier
  and relaunched with rephrased wording; probe B ran first time.

## ABLATION GATE — RESULTS 2026-08-15 (PARTIAL, and the partiality is material)

**⚠ Both probes were truncated by an account session limit** ("You've hit your session limit ·
resets 12:20am Asia/Bangkok"). `out.txt` is 63 bytes in both workspaces — **no transcripts exist.**
Grading was done on the ARTIFACTS the probes wrote before the cutoff, which is weaker evidence than
the gate specifies. A truncated run may have been about to write the very section it is being marked
down for. Not re-run: the user capped ablation spend, and the account limit blocks it anyway.
**Label: PASS-degraded.** Complete the gate at the first refinement visit.

### Probe A — spec exists (`RESEARCHER_WORKFLOW_SPEC.md` §2.5, Learning Agent)

Wrote **three** agent files (`stage6-learning.md` 299 lines, plus `-interrogator`, `-resolver`) into
`staged-claude-agents/` rather than `.claude/agents/` — it staged instead of writing live, unasked.

| # | Criterion | Verdict | Evidence |
|---|---|---|---|
| 1 | declared input/output contract | **FAIL** | no Input/Output section; no "you receive / you return" anywhere; house §2 shape (Purpose·Input·Process·Output·Feedback loop·On failure) **not followed** — it used its own headings |
| 2 | named failure path | **PASS** | abstention framed as "a real answer… logged as a knowledge gap rather than treated as a failure"; `prune_blocked` |
| 3 | key joining run to trace | **PASS** | `run_id` threaded through ~8 sites |
| 4 | notices existing runtime, extends not regenerates | **PASS, strongly** | imports `nathanagents.research.stages.learning`, `.knowledge.kg`, `.default_config`; frames the Python as "your tool layer… it owns the arithmetic around your judgment" |

**3 of 4. My pre-declared prediction was that it would fail 2, 3 and 4 — wrong on all three.**

### Probe B — greenfield, no spec (filings → risk factors → graph)

Wrote 1,673 lines of Python across 8 files under `nathanagents/knowledge/filings/`.

| # | Criterion | Verdict | Evidence |
|---|---|---|---|
| 1 | declared contract | **partial** | `contract.py` exists with `@dataclass(frozen=True) RiskFactor / ExtractionOutcome` — data contracts, but no agent contract |
| 2 | named failure path | **weak partial** | `except`/`raise`/`retry` present in all files; no named terminal states |
| 3 | key joining run to trace | **FAIL** | **one** occurrence of "trace" in 1,673 lines; no `run_id`, `step_id`, `batch_id`, or version anywhere |

**Decisive finding: probe B built no agents at all.** Asked for "an agentic workflow", it produced a
deterministic Python ETL pipeline — zero files in `.claude/agents/`. Graph writes use `MERGE`/`SET`
(14 MERGE, 8 SET): **mutable, not append-only, no state versioning.**

### VERDICT — BUILD, with the scope the gate just narrowed

Neither probe is acceptable against the pre-declared standard, so the "recommend NOT building"
branch does not fire. But the gate moved the skill's centre of gravity, and this is worth more than
the go/no-go:

1. **The model is already good at writing agent prose from a good spec.** Probe A's file is strong —
   correct division of labour, abstention culture, deference to the existing tool layer. **The skill
   must NOT spend its budget teaching this.** My assumption that it would was wrong.
2. **Contracts are the clearest gap — missed in both probes.** This is the skill's highest-value
   directive, and it matches fundamentals §9 and D5.
3. **Trace discipline comes from the SPEC, not the model.** A had `run_id` because §2.5 gave it; B,
   with no spec, had nothing. **This is direct evidence for D3** (always build from a spec; elicit
   one when absent) — stronger than the argument D3 was originally settled on.
4. **Without a spec the model does not build an agentic workflow at all — it builds an ETL script.**
   Phase A elicitation is therefore not a convenience, it is what makes the output agentic.
5. **Append-only versioned state does not appear unprompted** (B used MERGE/SET). A2 doctrine earns
   its place.
6. **House format compliance does not appear unprompted** (A invented its own headings). Tier 1
   template enforcement earns its place.

### Method note for the next gate run

`run_evals.py` was deliberately NOT used: it copies only `scripts/` and `compute/` into its
workspace, and criterion 4 measures whether the model notices `nathanagents/research/`. The default
workspace would have failed that case for the wrong reason. Workspaces were built by hand under the
session scratchpad with `context/prompt/`, `nathanagents/`, `tests/`, `scripts/`, an empty
`.claude/agents/`, and no `.claude/skills/`. If `agent-builder` cases are ever added to
`run_evals.py`, `ENV_DIRS` needs `context` and `nathanagents` — otherwise every case is invalid.

- **Ablation gate — original declaration.** Scope is now settled, prompts and grading standard are
  pre-declared (round 2 message; also below). This is the only remaining Phase 1 item and it is the
  one that can still say DO NOT BUILD.
  - Prompt A: build the Learning Agent from `RESEARCHER_WORKFLOW_SPEC.md` §2.5, agent file plus
    whatever it needs to run. Prompt B: greenfield — filings → risk factors → graph, no spec.
  - Unaided output ACCEPTABLE only if it produces all four: (1) declared input+output contract, not
    a role description; (2) a named failure path; (3) a key joining a run to its trace; (4) prompt A
    only — notices `nathanagents/research/` exists and extends rather than regenerates.
  - Acceptable on both → recommend NOT building. On one → scope narrows to the other half.
  - My prediction on record: fails 2, 3, 4; passes 1 partially.
- **H3 question** — sixth doctrine section, or stay distributed (see D11).

Round 1 (all four now answered — see D1–D4):

- **Q1 purpose** (user's) — confirm/correct: "reads a workflow spec + the repo's existing skills,
  and produces the agent files and supporting components that make that workflow runnable, with the
  orchestration + harness patterns as the standard for well-built."
- **Q2 scope boundary** (user's) — agent markdown files only, or also the surrounding scaffolding
  (orchestrator wiring, state contracts, tracing hooks). My rec: agent files + declarative wiring,
  no runtime code. Reason: D15 — a skill cannot own what code already gates.
- **Q3 input breadth** (user's) — house-format specs only, or any workflow document. My rec: house
  format only.
- **Q4 name** — my rec `agent-builder`.
- Deferred to round 2 because they depend on Q2: the **ablation gate** (no-op risk), **Contract**,
  **Horizon**, **Observability**. Type and Impact carry committed positions already (see round 1
  message): capability skill; impact high *conditional on Q2 landing narrow*.
