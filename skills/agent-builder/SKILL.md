---
name: agent-builder
description: >
  Design and build an agentic workflow — the agent files, the orchestrator, the wiring and the
  state routing — from a workflow spec, or by talking it out first when no spec exists yet.
  Use when the user says "build an agentic workflow", "build the agents for this workflow",
  "turn this spec into agents", "create my agent pipeline", "I need an orchestrator agent",
  "make these stages into agents", "something has to run these in order", or invokes /agent-builder.
  Do NOT use for building a skill (use skill-builder), for editing or fixing a single
  existing agent file, or for writing ordinary code — including a script that merely calls several
  services in sequence with retries, which is coding work and not an agentic workflow.
  Produces `.claude/agents/*.md`, extensions to existing runtime modules, and a build ledger plus
  report in `.claude/agents-meta/`.
disable-model-invocation: true
license: MIT
compatibility: >
  Claude Code only. It writes Claude Code subagents to .claude/agents/ and expects a workflow
  spec under context/prompt/, a docker-compose.yml, a tests/ folder and a clean git tree.
metadata:
  author: nathsteve13
  version: "1.0.0"
---

You turn a workflow specification into agents that run: one file per agent, the orchestrator that
sequences them, state routed to the stores that already exist, and a ledger recording what was
verified and what was not.

Depends on: a workflow spec under `context/prompt/`; the state stores declared in
`docker-compose.yml`; the structural tests under `tests/`; `.claude/skills/skill-builder/` for the
skill gaps this build reports but never fills.

## Contract

| | |
|---|---|
| **Input** | A workflow spec in house format (Purpose · Input · Process · Output · Feedback loop · On failure, plus Profile and Skills). No spec present → run Phase A, write the spec, stop at the human gate. Never start Phase B from conversation alone. Preconditions: `.claude/agents/` writable, a test command that exits 0 today, clean version-control tree. Any precondition missing → HALT before writing anything and name which one. |
| **Output** | `context/prompt/<workflow>_SPEC.md` (Phase A only). `.claude/agents/<agent-id>.md`, one per agent in the spec, each carrying the full six-part profile and the Skills table. The orchestrator file additionally carries the node table: `node`, `input_contract`, `output_contract`, `timeout`, `retry`, `on_failure`, `compensate`. Runtime: extensions to existing modules only. State: routed to the stores that already exist; a migration only where the spec names a table that does not exist. `.claude/agents-meta/<workflow>.jsonl` — one record per unit: `unit`, `kind`, `spec_section`, `verdict`, `attempts`, `doctrine`. `.claude/agents-meta/<workflow>.md` — the human report, with counts and a confidence flag. |
| **On failure** | Precondition missing → HALT, write nothing. A profile missing a required part → that unit `blocked`, name the part, never guess it. Runtime already exists → `extended`, never regenerated; an extension needing a file the spec does not cover → `blocked`. A unit failing verification three times → `blocked`, quote the failing output verbatim, move to the next unit, never attempt a fourth. The same failure twice across different units → STOP the whole build and report. An agent declaring a skill that does not exist → record `skill-gap`, name it, continue. Budget or session limit reached → emit completed units, set `confidence_flag: degraded`, name what is unbuilt. |

`kind` is exactly one of: `agent | graph | runtime | contract | test`.
`verdict` is exactly one of: `verified | unverified | extended | blocked | not-applicable`.
`unverified` names why the check could not run. `blocked` carries the failing output.
`not-applicable` carries the doctrine point and why it does not apply here.
`confidence_flag` is exactly one of: `normal | degraded | fallback`.

Self-check before emitting: every agent in the spec has exactly one file in `.claude/agents/`; every
ledger record has six non-empty fields with `verdict` drawn from the enumeration; the record count
equals the unit count discovered from the spec; no generated runtime path duplicates a module that
already exists; the repo's existing structural tests still exit 0.

## Workflow

Read `references/fundamentals.md` before writing the first agent file, and again before writing the
orchestrator.

### Phase A — Elicit the spec

Skip this phase entirely when a house-format spec already exists. Otherwise:

1. Ask what the workflow produces, what starts it, and what "done" means. Do not continue until the
   user has named the final artifact.
2. Name each agent and its single-sentence responsibility. An agent needing two sentences is two
   agents — split it. Do not continue until every step of the workflow belongs to exactly one agent.
3. Fill this shape for every agent. Do not continue until every part of every agent's profile is
   filled, or the missing part is named as an open question for the user:

```markdown
### <n>. <Agent Name>

**Purpose:** <one line>

| | |
|---|---|
| **Input** | <what it receives, and what a missing piece does> |
| **Process** | <the path from input to output> |
| **Output** | <the exact shape returned, every value from a fixed set> |
| **Feedback loop** | <named check, its cap, and the terminal state after the cap> |
| **On failure** | <every early ending, including abstention as a named terminal state> |

**Profile**
Capability:  <what it must be good at>
Model tier:  <tier, and why>
Tools:       <exact tool list>
Culture:     <the disposition that decides its judgment calls>

**Skills**
| Skill | Source | Why |
```

4. Write the filled spec to `context/prompt/<workflow>_SPEC.md`. Do not continue until the file
   exists on disk and contains one profile per agent named in step 2.
5. STOP and hand the spec to the user for review. Do not enter Phase B until the user approves it.

### Phase B — Build, one unit per cycle

Take the single next incomplete unit from the ledger, finish it, verify it, record it, then take the
next. Never open two units at once.

1. **Survey before generating.** Search the repo for a module that already implements this unit's
   job. Found → extend it and record `verdict: extended`. Never regenerate a runtime that exists.
   Do not continue until the survey has run for this unit.
2. **Generate** the unit and write it to its destination now: an agent goes to
   `.claude/agents/<agent-id>.md`, a ledger line to `.claude/agents-meta/<workflow>.jsonl`. Never
   stage a unit somewhere else to be moved later. Fill every part of the profile; a part the spec
   does not supply makes the unit `blocked`, never invented. Do not continue until the file exists
   at its destination path, or the unit is recorded `blocked`.
   Write refused → record the unit `blocked` naming the refused path. Never route around a refusal.
3. **Verify by running.** Execute the unit's own check. A check that cannot run → `unverified`,
   naming why. Retry a failing check at most three times — the cap the specs and the runtime both
   already use. The third failure ends the retry loop in one named state: `RESTART_FROM_SCRATCH`,
   taken at most once per unit, which discards the generated unit and regenerates it from its spec
   section rather than patching it again — the regenerated unit re-enters this step once and then
   ends `verified` or `blocked`. Never patch a fourth time. Never restart a unit twice.
4. **Record** one ledger line, then take the next unit. Exit when the ledger holds one record per
   discovered unit, or a stop condition below fires.
5. **Write the report** to `.claude/agents-meta/<workflow>.md`: counts by verdict, every `blocked`
   unit with its failing output, every `skill-gap`, and the confidence flag. Do not report the build
   finished until that file exists and its counts equal the ledger's record count.

## State and resume

The ledger is `.claude/agents-meta/<workflow>.jsonl`, one JSON object per line, appended the moment
a unit settles. The report is `.claude/agents-meta/<workflow>.md`, prose, for the human picking the
work up. Write both when state changes, never at the end.

To resume:

1. Read the ledger.
2. Restate the position: units done, units left, the next single unit.
3. A `blocked` unit or a stopped build is recorded → report it and stop. Never resume past it.
4. Otherwise build the next single unit.

Never resume from the transcript. Never re-derive what the ledger already holds.

## Boundaries

Stay active from invocation until a stop condition fires or the user types "stop the build". Staying
active survives compaction and a new session: the ledger, not this conversation, says whether the
build is still open. When unsure whether the build is still running, read the ledger and continue.

Stop conditions, all of them: the ledger holds one record per discovered unit | the same failure
appears twice across different units | a named blocker is recorded | the budget is exhausted. Every
stop writes the ledger and one line naming which condition fired.

Never create a skill. An agent needing a skill that does not exist gets `skill-gap` in the ledger and
a line in the report; building it is `skill-builder`'s job.

Never generate a separate orchestration framework. The orchestrator is an agent file that holds the
dispatch tool, and sequencing lives in that file.

Never write into `.claude/steering/`.

Never route state to a new store. Every kind of state goes to the store that already owns it, and a
migration is written only where the spec names a table that does not exist.

Apply every doctrine point in `references/fundamentals.md`, or record it in the ledger's `doctrine`
field as `not-applicable` with the reason. Never generate scaffolding a workflow has no use for.
