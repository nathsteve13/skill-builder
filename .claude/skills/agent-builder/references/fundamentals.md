# Fundamentals — what a base model does not already supply

**The one question this file answers:** *What must be true of an agent's contract, state handoff,
failure path and context delivery for an agentic workflow to be debuggable in production?*

**Gate record.** That question was put to the model unaided on 2026-08-16. The unaided answer was
strong: it volunteered typed and versioned I/O, schema versions stamped on records, an abstain path
as a legal return value, provenance per field, an append-only ledger keyed by a propagating run id,
explicit reducer semantics at fan-in, resumability from a checkpoint, the four failure classes and
why collapsing them into one `except: retry` fails, per-class retry budgets, compensation for
partial completion, and that silent degradation is worse than crashing.

**Everything it covered has been deleted from this file.** Restating it would cost tokens on every
read and teach nothing. What remains is what it did not volunteer, plus the facts about this
repository it cannot know.

---

## 1. Topology — agents never call each other

Route every call through the orchestrator. Enforce three consequences:

- **Never let an agent name its successor.** An agent whose instructions say "then hand this to the
  compute agent" puts the graph in two places, and two copies drift.
- **Never let an agent read the state store directly.** It receives its input as an argument.
- **Never let an agent know its position.** The same agent behaves identically as step two or step
  seven. This is what makes it testable alone.

On this platform a subagent returns to whoever dispatched it and cannot call a peer, so the rule is
half-enforced already. The open question is never *whether* a coordinator exists — only what it is.

## 2. The orchestrator's four jobs

An orchestrator owns all four. Check each when generating one:

| Job | Owns |
|---|---|
| Execution graph | what runs next, what runs together, where results join |
| State custody | the only writer to the store; hands each agent its input |
| Failure policy | retries, timeouts, the compensation walk |
| Trace emission | run id, step id, inputs, outputs, cost |

A file that lists steps but owns no state and no failure policy is a document describing a sequence.
Never call it an orchestrator.

## 3. The graph is a table, not prose

Write the execution graph as a parseable table inside the orchestrator agent file. Never leave it as
prose, and never split it into a second file — two files describing one sequence drift.

Every node declares all seven fields:

```
node | input_contract | output_contract | timeout | retry | on_failure | compensate
```

Write `compensate: none — nothing external written` when nothing needs undoing. Never leave the
field blank; a blank reads as forgotten.

`retry` names **which failure classes are retryable**. A transport failure is retryable. A contract
violation is resampling, and resampling without a quality gate launders a bad answer into an
accepted one — the retry count then decides quality, which is the wrong signal.

## 4. Timing — when an instruction reaches the agent

For every requirement, choose a slot. The slots cost differently:

| Slot | Cost | Survives compaction | Arrives with evidence |
|---|---|---|---|
| Session start | paid every run, competes for attention | poorly | no |
| Step start | paid when that step runs | loaded fresh | no |
| On violation (test or lint message) | paid only when violated | yes | yes — the failing case is attached |
| Post-hoc review | one review pass | yes | yes — the whole artifact |

**Apply this test: frontload only what changes what the agent does first. Defer everything that can
be checked after.**

Assume early context is paged out. A requirement that must hold at the end of a long run cannot be
delivered only at the start of it — re-inject it as a check that fires late.

## 5. Guardrails — cheapest deterministic mechanism first

Choose the cheapest mechanism that catches the class deterministically. Never spend a model call on
something a test can decide.

```
lint / structural test   ->  deterministic, ~free       PREFER
reviewer pass            ->  judgment, costs a call     only when a test cannot decide
```

**Write every error message as a prompt.** State what is wrong, why the rule exists, and what to do
instead. `"missing Output row"` teaches nothing. `"the Output row is missing: every agent declares
the exact shape it returns, because the next agent validates against it — add the row naming each
field and its fixed value set"` gets fixed on the first attempt.

**Assert the structure of what you generate, not only its behaviour.** This repo already does this
and the generated work must keep passing it: `tests/research/test_interrogation.py` asserts agent
frontmatter `model:` and `tools:` at exact values, and
`tests/research/test_script_blocks_are_self_contained.py` asserts every `python -c` block binds
every name it uses, because each block is a fresh process.

**Give a reviewer written criteria and only the artifact.** A reviewer holding the reasoning that
produced the work inherits its blind spots. A reviewer with no enumerated criteria passes work it
has already found defects in.

## 6. This repository's routing rules — facts, not judgment

**There is no separate orchestration framework, by decision.** `RESEARCHER_WORKFLOW_SPEC.md` §9:
*"This workflow runs on Claude Code subagents and artifact files. No separate orchestration
framework."* Sequencing is the orchestrating session's own control flow; shared state is artifact
files plus PostgreSQL; retries are a counter capped at three. There is no dynamic branching, no
parallel fan-out with joins, and no mid-execution interrupt. Never generate a framework.

**Route state to the store that already owns it. Never introduce a new store.**

| State | Goes to |
|---|---|
| Run position and status | the PostgreSQL `run_log` table |
| Results | `compute_results` |
| Anything unanswerable | the gap tables — `data_gaps`, `compute_gaps`, `knowledge_gaps` |
| Player states | the State knowledge graph |
| Framework reference | the main knowledge graph, read-mostly |
| Retrieved text | the Chroma store, read-only |
| Position within a run, across sessions | the run's artifact file |

§5.5 declares seven tables: `raw_data`, `compute_results`, `data_gaps`, `compute_gaps`,
`knowledge_gaps`, `state_kg_snapshots`, `run_log`. Write a migration only for a table the spec names
that does not exist.

**Append-only versioning yields to §4 here.** The State knowledge graph is mutable, versioned by
`state_kg_snapshots` and governed by §4's prune-and-rewire lifetime rules. Never propose replacing it
with an append-only log.

**The retry cap is three.** Every `Feedback loop` row in the specs that names a cap names three, and
the runtime uses the same figure. Match it; never invent a different cap.

**Write nothing into `.claude/steering/`.** It is empty and nothing references it. Steering in this
repo means a hook that injects text, not a folder of documents.

**Treat spec claims about the filesystem as stale until checked.** `GAME_THEORY_TREE_SPEC.md` §10.1
states `.claude/hooks/` was verified to hold two hook files; that directory does not exist. Verify
any path a spec asserts before building on it.
