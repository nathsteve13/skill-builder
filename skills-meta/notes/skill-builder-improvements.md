# Session retrospective — mistakes made while building the researcher-agent skills

Not a build record and carries no `PHASE:` line — the resume procedure must skip it.

Session: 2026-08-12. Built `howell-kg-rag`, `epistemic-interrogation`, `epistemic-resolution`.
Written at the user's request so `skill-builder` itself can be improved. Every entry names what went
wrong, why, and the rule that would have prevented it.

---

## A. Context not covered — I measured the wrong thing

**What happened.** Asked how many metrics connect to a player, I traced only `actor -> metric`
(control) and reported **51 of 111 unreachable**. The user pointed out that a metric can also move a
player — the reaction direction. Re-measured with both directions: **23 unreachable, not 51.** I had
understated coverage by 28 metrics, and had already built a coverage argument on the wrong number.

**Root cause.** I let the *existing code* define the *domain* question. `fetch_controlling_actors`
traverses control-only, so I measured control-only. The domain question — "is this metric connected
to a player?" — was never mine to answer from an implementation detail.

**Rule for skill-builder.** State the domain question in the domain's own words before measuring it.
Then check what the code implements. A gap between the two is a finding, not a definition.

**Related instance.** I claimed *"no 5th skill needed for data sourcing"* after counting 106 source
files. I had not read their contents. Grepping found `no API`, `manual download`, `manual entry`
markers — the user was right that some inputs have no script at all. **Counting files is not reading
them.**

---

## B. Misalignment — I decided things that were the user's to decide

**Three instances.**

1. **`howell-viz-conventions`.** I recommended deferring it because "only 39 of 119 units carry a
   chart_type_proposed, so the knowledge doesn't exist to write down". The user's framing: the 80
   units *without* a proposal are exactly why the skill is needed — it is a **derivation procedure**,
   not a lookup table. I had silently decided *what the skill was for*, then argued against my own
   version of it.
2. **`state-kg-operations`.** Part of my argument was "the State KG has 0 nodes". It is empty *by
   design* before the first run. A pre-run empty store is not evidence of irrelevance.
3. **The combined-vs-split epistemic skill.** I recommended one skill, arguing a split would
   duplicate the angle definitions. When the user pushed on token cost I actually mapped what each
   role needs — the Resolver never needs the angle definitions. **Overlap was near zero and my stated
   reason collapsed.**

**Root cause.** The process demands committed recommendations, and I gave them — but on questions of
*purpose*, where the premise was mine rather than the user's. A confident recommendation resting on
an unstated assumption about intent is worse than a question, because it looks like analysis.

**Rule for skill-builder.** Split Phase 1 questions into two kinds and treat them differently:
- **Purpose questions** — what is this skill *for*, what job does it do. Always the user's. State
  your reading of the purpose explicitly and get it confirmed *before* arguing impact or no-op risk.
- **Construction questions** — how it should be built, tested, retired. Commit hard, defend, yield
  only to new facts.

I argued impact and no-op risk against a purpose I had assumed. That ordering is the bug.

---

## C. Deciding without the full context of the knowledge graph

**What happened.** I surveyed the graph structurally (labels, counts, property keys) early, but did
not cross-read the **book** for the same entities until much later. When I finally did, it changed
the design: `policyspace` has **zero causal edges**, yet its own `plain` field says *"How many rate
cuts the Fed actually has left"* and the ch14 passage names the Fed, ECB and BoJ in one sentence.
Structure said "unconnected"; meaning said "obviously the Fed's". Had I read them together at
Phase 0, the coverage analysis in **A** would have been right the first time.

**The user's prescription, adopted verbatim:** read the knowledge graph first, then validate what it
means against the book in the vector store, and only then write the skill.

**Rule for skill-builder.** For any skill touching a knowledge graph, Phase 0's survey is a **paired
read**, not a structural survey: for each entity the skill will actually act on, read the graph
structure *and* retrieve the book passage, and record where the two disagree. Structure alone
describes what was written down. It does not describe what is true.

---

## D. Observability was absent, and nothing in the process asked for it

**What happened.** I built three skills whose decision trails existed only as prose. A grep for
`langfuse|tracing|span|run_id|trace` across all three returned **no match**. The user's own spec
devotes §10 to Langfuse and asks for `question_verdict` on resolver spans — none of my skills
produced it. Surfaced only when the user introduced their five-pillar framework.

**Root cause.** I treated §10 as agent/infrastructure concern and never asked whether a *skill*
should emit trace-ready output. `skill-builder` has no root node for it, so nothing forced the
question.

**Rule for skill-builder.** Add **observability** as a mandatory Phase 1 root node: *what does this
skill emit that can be queried later, and what is the key that joins it to a run?* A skill whose
only record is prose cannot be debugged in aggregate, however well it is written.

---

## E. I wrote directives against remembered field names, not real signatures

**What happened.** My availability rules told the agent to check an edge's `why` text and a node's
`desc`. **`CausalEdge` has neither** — it carries `source`, `target`, `rel_type`, `sign`,
`sign_provenance`. **`InterrogationCandidate` has no `desc`.** Both rules were unexecutable. Caught
only because the user demanded "stupid detail" and I finally read the dataclasses.

I had also told the skill to read `sign_proposed` when the code already resolves it into `sign` +
`sign_provenance`; and I nearly confused `Retrieved.score` (cosine similarity, higher is better) with
the `distance` that `rag_query.py` prints (lower is better) — opposite polarity.

**Rule for skill-builder.** Before writing any directive that reads a field, open the definition of
the type that carries it. Phase 2's ground-truth step proves *queries*; it must also prove **field
names**. A directive naming a field that does not exist is a silent no-op.

---

## F. I designed from my summary of the spec, not the spec text

**What happened.** I read `RESEARCHER_WORKFLOW_SPEC.md` once at intake and designed from memory.
I missed §2.5.1's *"Culture: Adversarial toward the state, not toward the agent. The goal is to find
where it breaks."* — arguably the single most important line for the Interrogator. Without it the
skill would have produced polite clarifying questions instead of attacks. Found only because the
user asked me to check alignment against their document.

**Rule for skill-builder.** Phase 2 re-reads the exact source-document section for the component
being designed, and the Phase 3 gate carries a line-by-line alignment table against it. Intake
reading is for scope; design reading is for detail. They are different reads.

---

## G. I wrote numbers into a skill that I had never measured

**What happened.** I used `1350:2436` as an invented placeholder graph fingerprint in cache
examples, then later wrote it into `references/schema.md` **as fact**, in two files. The real value
is **`1352:2477`**. Caught only because I chose to verify while applying an unrelated fix.

**Rule for skill-builder.** Every number that appears in a skill file must come from a command run
in that session, and the ship checklist must include: *no number in a skill file is unsourced.*
Placeholders in examples are how invented numbers become documented facts.

---

## H. Defects in code I authored, caught by my own tests

Recorded because the safeguards worked and are worth keeping.

- A **non-English token** (`этот`) ended up in the stopword list — a straight authoring slip.
- **Plural folding was missing**, so `"rate cut headroom for the Fed"` and `"headroom, rate cuts —
  Fed"` produced different cache keys. That **failed the user's own stated requirement** — the whole
  point was that rephrasings hit the same entry. My design claimed it worked before any test ran.
  Fixed with deterministic singularisation.

**Rule for skill-builder.** When a skill claims a behaviour the user explicitly asked for, that
behaviour gets a test before the design is presented as working — not after.

---

## I. My own ship-checklist automation false-passed

**What happened.** Checking "every numbered step has an exit condition", my grep looked ahead a fixed
number of lines and matched the *next* step's `Exit:` line. Step 5 of `howell-kg-rag` had no exit
condition and was reported OK. Caught by reading the file directly.

**Rule for skill-builder.** A structural check that scans a window must be bounded by the block it is
checking, not by a line count. And when an automated check passes, spot-read one case by hand — a
check that cannot fail is not a check.

---

## J. I broke skill-builder's own resume convention in its own notes file

**What happened.** `skill-builder` states: *"Keep its first line as `PHASE: <0-6> | ...`"*. I wrote
`researcher-agent-skills.md` with a markdown title on line 1 and the `PHASE:` marker on line 3 — and
kept it that way for the whole session. A fresh session following the resume procedure literally
looks at the first line and would find a heading, not a phase. Found only when the user asked whether
the remaining skills could be built in a new session and I checked whether the handoff actually
worked.

The session that writes the notes never needs the resume path, so the defect is invisible until the
exact moment it matters most.

**Rule for skill-builder.** Add to the ship checklist / Phase 6 sweep: **the notes file's line 1 is
the `PHASE:` marker**, verified mechanically (`head -1`), not by eye. Better still, have
`skill-builder` verify the resume path before declaring any phase complete — read the notes file
back as a cold reader would and confirm the first line is the marker.

---

## K. Smaller items

- **Started Docker without asking.** Reversible and low-risk, but it was an environment change made
  on my own initiative. Later the daemon stopped mid-session and I continued designing against
  earlier-verified results without flagging the instability promptly.
- **Skipped the subagent contract-proof** that `io-contract.md` requires, because this session forbids
  dispatching subagents. I disclosed it and substituted my own walk-through — weaker evidence, and I
  proceeded to the gate anyway rather than flagging it as a gate-blocking condition.
- **A rule in the body but not in the description.** `epistemic-resolution` forbade writes in
  `## Boundaries` but its description never excluded them. A skill fires on its description alone, so
  the rule could never have prevented the misfire. Caught by my own trigger review — the review works.

---

---

## L. The dominant defect of the 2026-08-14 session: checks that test the wrong branch

Recorded on 2026-08-14, after it appeared **four times in one session across three different
skills**. Every instance cost a full 3-trial run, and in three of the four the skill was behaving
**correctly** and was scored as failing.

| # | Skill | The check | What the contract actually said |
|---|---|---|---|
| 1 | `epistemic-interrogation` | positives 2–6 checked for an `angle_basis` block | With no candidate supplied, the Input row requires `UNANSWERED` and **no** questions. The cases failed the skill for obeying its contract and **passed it for inventing evidence** |
| 2 | `epistemic-interrogation` (the fix) | banned the string `angle_basis` outright | The skill refuses correctly *while naming* the block it cannot build. Banned a correct explanation |
| 3 | `howell-viz-conventions` | checked the **response** for `verification: inferred` | The Output row puts that field in the **appended record**; the trace trailer deliberately omits it |
| 4 | `howell-viz-conventions` | case 1 demanded a chapter-13 quote for `cu_gli`'s chart type | The node **already carries** `chart_type_proposed`, so the correct path is Tier 0 with `convention_source: kg_field` and no book search at all |
| 5 | `player-state-mapping` | banned the phrase "pressures the Fed" | The prompt asks the skill to explain *why* it is a control reading; naming what a reaction reading looks like, to rule it out, is a correct answer |

**Root cause.** A check was written from what a *good answer looks like in general*, not from the
branch of the contract the case actually exercises. A contract has several legal endings — produce,
refuse, abstain, Tier 0 hit, degraded — and a case exercises exactly one. Testing for the produce
branch's artifact on a case that must refuse measures the skill's willingness to fabricate and scores
it as success.

**Rules for `skill-builder`:**
1. **Every case names its branch before its checks are written.** Produce | refuse | abstain |
   fallback. The `evals/<name>.md` table gains a Branch column, and a case whose branch is unstated
   is not ready to run.
2. **A check asserts the artifact, never the vocabulary.** Forbid `evidential: available` (an emitted
   block), never the word `angle_basis` (which a correct refusal may name while explaining itself).
3. **Name where the contract puts the thing before choosing what to scan** — the response, an
   appended file, or the database. Three different checks; scanning the wrong one fails a working
   skill.
4. **When a workflow has an early-exit path (a cache hit, a Tier 0 lookup), at least one case must
   take it, and its checks must not demand the artifacts of the long path.**

## Proposed changes to `skill-builder`, in priority order

1. **Phase 1 — split purpose questions from construction questions.** Confirm the skill's purpose
   before arguing impact or no-op risk. (**B**, the most expensive mistake of the session.)
2. **Phase 0 — paired grounding read.** Graph structure *and* book meaning for the entities in
   scope, with disagreements recorded. (**C**, **A**.)
3. **Phase 1 — add observability as a mandatory root node.** What is emitted, and what key joins it
   to a run. (**D**.)
4. **Phase 2 — prove field names, not only queries.** Open the type definition before writing a
   directive that reads a field. (**E**.)
5. **Phase 2 — re-read the exact source-document section**, and put a line-by-line alignment table
   in the Phase 3 gate. (**F**.)
6. **Ship checklist — add "no unsourced number".** Every figure traceable to a command run this
   session. (**G**.)
7. **Ship checklist — add "declared dependencies".** Every skill names the skills it relies on.
   `epistemic-*` depended on `howell-kg-rag` and said so nowhere until the five-pillar audit.
8. **Ship checklist — fix the step/exit check** to scan the step's own block. (**I**.)
9. **Eval guide — require the pass threshold to be written before the run.** pass^k, not pass@k,
   and ablation required before a skill is called valuable. (**D**, pillar 1.)
10. **Phase 0 — treat a pre-run empty store as expected**, never as evidence that a skill is
    unnecessary. (**B2**.)

## The user's five pillars — to be adopted as a review gate

Their framework, recorded for incorporation: (1) success/evaluation defined, (2) validate AI
decision / observability, (3) data foundation, (4) orchestration *(deferred to agent-build time)*,
(5) governance and maintainability. Applied to this session's three skills the audit returned:
1 PARTIAL, 2 **FAIL**, 3 STRONG, 5 PARTIAL. Pillars 2 and 5 map to proposals 3 and 7 above; pillar 1
maps to proposal 9.
