# Long-running and complex skills

Long runs fail for three reasons. Every mechanism below exists for one of them.

- **Context** — the session ends, compacts, or rots. What was in the head is gone; only what is on disk survives. Compaction is not coherence: a lossy summary drifts.
- **Planning** — the skill attempts the whole job at once, half-finishes, and leaves nothing behind that says what is done.
- **Self-judgment** — the model grades its own half-built work generously and moves on. This is the failure nobody expects and everybody hits.

Build only what the horizon requires. Scaffolding a skill that does not need it is not safety — it is a no-op, and the pruning pass deletes it.

## What each horizon gets

| Mechanism | one-shot | session-persistent | multi-session |
|---|---|---|---|
| 1. Persistence rules | — | required | required |
| 2. Bounded cycles with named terminal states | — | required | required |
| 3. Enumerated stop conditions | — | required | required |
| 4. State artifacts on disk | — | — | required |
| 5. Resume procedure | — | — | required |
| 6. One unit of work per cycle | — | — | required |
| 7. Independent verification | — | — | required |
| 8. Circuit breaker | — | — | required when the skill retries |

A `one-shot` skill gets none of this. Write `Horizon: one-shot — no state, no resume, no cycles` to the notes and move on.

## 1. Persistence rules

Name the condition that keeps the skill active on every turn, the exact phrase that turns it off, and the drift it refuses. State the unsure case outright — "still active if unsure" — because the silent failure is a skill fading after twenty turns while both sides believe it is on.

## 2. Bounded cycles with named terminal states

Every loop states its cap and every exit, by name: "retry at most 3 times, then `<named state>`". Never "retry until it works".

Depth 1 only. A skill never verifies its own verification — recursive self-interrogation has no natural stopping point and consumes the whole run's budget.

Include `RESTART_FROM_SCRATCH` as a terminal state whenever the work can be rebuilt. A harness that can throw everything away and begin again beats one that keeps patching the same thing: bounded retries alone leave the skill hill-climbing a dead end.

## 3. Stop conditions

Enumerate them in the body: budget exhausted | work complete | same failure twice | a named blocker. Every stop writes the state artifact and one line naming which condition fired. A run that stops without saying why cannot be resumed and cannot be debugged.

## 4. State artifacts — two files, split by reader

**The ledger** holds machine state, in a structured format (JSON, or a fixed table with fixed columns). Models rewrite free prose and lose the state; they leave structured fields alone. It holds exactly: the step, what is done, what is left, the last error, and the budget used. Nothing else — a ledger that also carries narrative gets summarized, and the state goes with it.

**The log** holds decisions and breadcrumbs, in prose, one timestamped line per attempt: what was tried, what the check said, what was fixed, whether it worked. This is the file a human reads to pick the work up.

Write both the moment state changes, never at the end. State written at the end is state you do not have when the run dies.

## 5. Resume procedure — four steps, in the body

1. Read the ledger.
2. Restate where the work is: step, done count, next unit.
3. A blocker or a tripped breaker is recorded → stop and report it. Never resume past a recorded blocker.
4. Otherwise do the next single unit.

Never resume from the transcript, and never re-derive what the ledger already holds.

## 6. One unit of work per cycle

Take the single next incomplete unit, finish it, check it, record it, then take the next. A cycle that starts three units finishes none of them and leaves the ledger lying about all three.

## 7. Independent verification — self-grading is not verification

The skill's own mechanical self-check (`io-contract.md`, fill rule 4) catches shape: a missing column, an invented value. It cannot catch a wrong answer, because the context that produced the answer is grading it.

For `multi-session` skills, correctness is decided by one of these, in this order of preference:

- a command whose exit code decides — a test, a linter, a query returning a count;
- a separate subagent that sees **the artifact and never the reasoning that produced it**, judging against an enumerated written criteria list, at a model tier no lower than the producer's;
- the user, at a named gate.

A critic handed the producer's reasoning inherits its blind spots and rubber-stamps. Hand it the output only. Tuning a standalone critic to be harsh is tractable; tuning a builder to be self-critical is not.

Enumerate the criteria. An unenumerated critic is generous by default — it finds a real defect, files it as something to fix later, and passes the work anyway.

## 8. Circuit breaker

The same failure appears twice, or a cycle's pass rate falls below the level the skill names → STOP and report. Never attempt a third variation of the same approach. A repeated failure means the cause sits upstream of the retry: the input, the plan, or the contract. The breaker firing is the skill working.

## Keep the up-front plan high-level

Plan the sequence, not the granular technical detail of every unit. An error in a detailed up-front plan cascades through every later unit and magnifies over the length of the run. Granularity belongs in each unit's contract, decided when that unit starts and the facts are known.

## Provenance

The state-artifact plus resume procedure, the circuit breaker, and bounded rework cycles are this repo's own pipeline patterns. The three failure buckets, the structured-state finding, one-unit-per-cycle, `RESTART_FROM_SCRATCH`, and the separation of producer from critic come from Anthropic's long-running-agents work (blog post and AI Engineer talk, 2026). Neither is required reading: every rule above stands on its own.
