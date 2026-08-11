# NathanAgents — skill-builder

A meta-skill for [Claude Code](https://code.claude.com/docs/en/skills) that turns an idea into a new, tested skill **through discussion rather than blind generation.**

The problem it solves: asking an agent to "write me a skill" produces a plausible markdown file in about twenty seconds. Measured across a large public corpus, machine-written skills underperform human-written ones and can score **net negative** — they burn description tokens in every session and give nothing back. skill-builder exists to make the twenty-second version impossible: it interviews you, grounds every claim against your actual environment, defends its positions, refuses to build ideas that shouldn't exist, and tests what it ships.

```
/skill-builder                    # or just: "let's create a new skill"
/skill-builder my-idea.md         # or point it at a doc
"my caveman skill didn't trigger on 'be brief' — fix it"    # refinement, not a rebuild
```

---

## What kind of skills it builds

Every skill gets classified on three axes before a single file is written. The classification is not paperwork — it decides what gets built and, more importantly, what does **not**.

### Axis 1 — Type: what the skill is for

| | **Capability skill** | **Preference skill** |
|---|---|---|
| Teaches | something the model can't do reliably alone — a specific API, a tool, a procedure | your way of working — style, conventions, house rules |
| Written as | facts and procedures | behavior directives |
| Tested by | outcome checks | style checks |
| Decays because | models improve and absorb it → **needs a retirement test** | your real preferences drift from what's written |

### Axis 2 — Horizon: how long the work lives

This is what makes a skill survive complex, long-running tasks — and what keeps a trivial skill trivial.

| Horizon | Means | What gets built |
|---|---|---|
| `one-shot` | finishes inside one response | **nothing extra.** Scaffolding here is a no-op and gets deleted |
| `session-persistent` | stays active across the turns of one session, nothing on disk | persistence rules, bounded cycles with named terminal states, enumerated stop conditions |
| `multi-session` | the work outlives the session | all of the above, plus a structured state ledger, a resume procedure, one-unit-of-work-per-cycle, independent verification, and a circuit breaker |

### Axis 3 — Contract tier: who reads the output

| | **Tier 1** | **Tier 2** |
|---|---|---|
| Reader | the human in the conversation, same turn | another agent, a script, or a later session — or the skill writes a file |
| Form | the opening sentence names input and output. **No `## Contract` section at all** | a `## Contract` table: Input, Output, On failure |
| Also required | — | every emitted value drawn from a named set, one mechanical self-check before emitting, a confidence flag when partial output is allowed |

The gate is mechanical: **if anything other than the human in the conversation reads the output, it is Tier 2.** This matters most for skills you attach to an agent — when you use a skill yourself and it misfires, you notice and re-prompt. An agent has nobody in that loop, so the description and the contract carry the whole load alone.

### How that plays out

| An idea like… | Type | Horizon | Tier |
|---|---|---|---|
| "always answer in compressed prose" | preference | session-persistent | 1 |
| "write commit messages my way" | preference | one-shot | 1 |
| "use the Stripe API correctly" | capability | one-shot | 1 |
| "review this diff, emit findings another agent will act on" | capability | one-shot | **2** |
| "sweep my knowledge graph for gaps" | capability | multi-session | 2 |
| "migrate the whole test suite to pytest" | capability | multi-session | 2 |

Note row 4: Tier 2 is not the same as long-running. A single-turn skill whose output is consumed by a machine still needs the full contract.

### What it refuses to build

A recommendation **not** to build is a valid, expected outcome, and it is not softened:

- **Low impact** — fires rarely, or saves seconds. Its description costs tokens in every session forever, and a library of marginal skills measurably degrades the agent carrying it. Marginal is worse than neutral, not merely wasted.
- **Base-model no-op** — Claude already does this without the skill. Tested by reasoning through two example prompts, not by assertion.
- **Unnamed output** — an idea that cannot say what you'll be holding when it finishes isn't ready. This is the single most common cause of "it did the work, but not what I wanted."
- **Unreachable ground truth** — a skill that acts on a live system whose system can't be reached. It stops and tells you rather than writing directives from memory.

---

## The workflow

```mermaid
flowchart TD
    IDEA["your idea — in chat or as a markdown doc"] --> P0
    P0["Phase 0 · Intake and ground<br/>scope the survey · probe environment, repo, notes<br/>restate the idea AND the grounding"]
    P0 -->|you confirm the restatement| P1
    P1["Phase 1 · Grill<br/>5 root nodes: type · impact · no-op risk<br/>contract · horizon<br/>frontier rounds, each carrying a recommendation"]
    P1 -->|low impact · base-model no-op · unreachable system| STOP["recommend NOT building,<br/>and say why"]
    P1 -->|frontier empty| P2
    P2["Phase 2 · Design<br/>description → contract → durability →<br/>directives → freedom level → ground truth → prune"] --> P3
    P3["Phase 3 · Closing gate, then align<br/>every item dispositioned as resolved,<br/>logged fact, or carried assumption"]
    P3 -->|changes wanted| P2
    P3 ==>|YOUR EXPLICIT OK — the only approval gate| P4
    P4["Phase 4 · Build<br/>write the approved files, then run the<br/>10-item mechanical ship checklist"]
    P4 -->|an item fails| P4
    P4 -->|zero failing items| P5
    P5["Phase 5 · Test<br/>4 case types, isolated per run,<br/>with the skill loaded then unloaded"] --> P6
    P6["Phase 6 · Final sweep<br/>retirement condition and its trigger<br/>notes set to PHASE: done"]
```

| Phase | What happens | Exit condition |
|---|---|---|
| **0 · Intake and ground** | Reads the idea, then **surveys your environment before restating it** — discovers which context sources the project has, probes each to `live` / `down` / `unregistered` / `absent`, and surveys the structure of the live ones. An interview built only on your prose asks you for facts that were sitting on disk. | you confirm the restatement |
| **1 · Grill** | Interviews you in rounds. The design is a *tree*; each round asks the whole frontier — every question whose prerequisites are settled — numbered, each with a committed recommendation. Facts are looked up, never asked. Every recommendation cites a grounding fact where one exists, and every root node must name one way the grounding complicates the idea. | the frontier is empty |
| **2 · Design** | Description first (the trigger is where most skills fail), then the I/O contract written into the skill's **body**, then only the durability the horizon actually requires. Then directives over passive info, the right freedom level, expectations pushed into `references/`, ground truth proven against the real system, and a pruning pass. | — (flows into the gate) |
| **3 · Closing gate, then align** | Every question, finding and assumption gets an explicit disposition: **resolved**, **logged fact**, or **carried assumption**. Then the full design — contract included, exactly as it will appear — goes to you. | **your explicit OK.** The only approval gate |
| **4 · Build** | Writes exactly the files the approved design named. Then runs a 10-item mechanical ship checklist: dead reference paths, hedged directives, contract at the wrong tier, unenumerated values, orphan files, scaffolding the horizon didn't ask for. | zero failing items |
| **5 · Test** | ~10 machine-runnable cases across four types — `trigger-positive`, `trigger-negative`, `contract`, `resume` — each run in an isolated workspace, then **run again with the skill unloaded**. A failing case is fixed at most 3 times, then labelled PASS / PASS-degraded / BLOCKED. Every label is reported. | every case carries a label |
| **6 · Final sweep** | Confirms carried assumptions and objections are on record, then writes the retirement condition **and the trigger for checking it** — next refinement visit or next model upgrade, whichever comes first. | notes set to `PHASE: done` |

### The gates

Three places the workflow stops and waits, and nowhere else: **you confirm the restatement** (Phase 0), **you give an explicit OK on the design** (Phase 3), and **the ship checklist passes** (Phase 4). After the Phase 3 OK it builds without asking again.

### Resuming an interrupted build

The notes file is the build's state, not just its history. It carries a `PHASE:` first line and an `## Open frontier` section, both rewritten as things settle. So a build can span days:

1. Read the notes file — or glob for a `PHASE:` line that isn't `done`.
2. Restate the phase, the settled decisions, and the open frontier. Wait for confirmation.
3. Never re-ask a question the notes already answer.
4. Resume at the recorded phase.

### Refining a skill that already exists

A failure report does **not** restart Phases 0–6. It runs a six-step loop, and the important part is step 2:

1. **Eval first** — capture the failing prompt as a new case *before* touching the skill. A fix without a failing case is a guess.
2. **Diagnose by failure class.** Read the trace, then name the class: it never fired → the **description**; it fired, did the work, and the output was the wrong shape → the **contract**; it fired and lost its place across a long session → the **horizon**. Sending every failure to the description is how wrong-shaped output goes unfixed for months.
3. **Grill the fix** — a small tree covering only what this fix opens.
4. **Smallest fix that flips the new case**, then re-run the full set. A fix that breaks an old case is a regression.
5. **Prune while you're there** — duplication, sediment, no-ops. Refinement visits are when sediment gets caught.
6. **Note it inline** — what failed, what changed, which case now guards it.

---

## What makes it different

- **Defend-or-yield.** Push back without new evidence and it holds its position, restating its strongest argument shorter. It challenges an override exactly once when its recommendation was backed by a cited fact, and yields instantly when it was mere preference. Your call always wins — but its objection goes on the record in `notes/`.
- **Test first, then write.** Any skill acting on a live system proves its queries against the real system *before* a file exists. Unreachable system → it stops and says so, rather than inventing directives.
- **Every skill declares its I/O.** What it consumes, what it emits with values drawn from named sets, what it does when it can't, and one mechanical check it runs on its own output before emitting. Sized to who reads that output.
- **Self-checking is not verification.** A skill's own check catches *shape* — a missing column, an invented value. It cannot catch a wrong answer, because the context that produced the answer is grading it. Correctness goes to a command whose exit code decides, or to a critic that sees the artifact and **never the reasoning that produced it**.
- **Ablation on every test run.** Every case runs with the skill loaded and unloaded. Passing without the skill is the retirement signal; behavior identical in both runs is a no-op to delete.

## Data sources are changeable

The *procedure* is portable and names no product: `references/grounding.md` covers how to discover a project's context sources, probe each to one of four states (they take different fixes — a stopped service and an unregistered tool server are not the same problem), and survey structure by kind of store: graph, relational, document, HTTP, file corpus.

The *answers* are machine-specific and live in one replaceable file: `references/data-sources.md`. Here it points at three local Docker services (two Neo4j knowledge graphs and a PostgreSQL research database from `docker-compose.yml`, reached through the MCP servers in `.mcp.json`). **Replacing that file does not touch the procedure** — that separation is enforced mechanically, by grepping for product names and requiring every hit to be inside it.

To adopt skill-builder elsewhere:

1. Rewrite `references/data-sources.md` for your systems — how to connect, and one or two proven query paths (a tool first, a CLI fallback second).
2. Point `.mcp.json` at your systems so Claude queries them directly instead of shelling out.
3. Keep the schema snapshot dated and honest. Phase 0 re-probes and rewrites it; a source that can't be reached gets marked unverified rather than refreshed from memory.

## Layout

```
.claude/
  skills/
    skill-builder/
      SKILL.md                    # the workflow + behavior rules (~100 lines, by design)
      references/
        fundamentals.md           # the standard every skill idea is judged against
        grounding.md              # portable: discover + probe + survey a project's context
        io-contract.md            # what a skill consumes and emits, and how to check it
        long-run.md               # horizon gate + the 8 mechanisms long runs need
        skill-template.md         # the skeleton + the mechanical ship checklist
        eval-guide.md             # case types, regex-first asserts, mandatory ablation
        data-sources.md           # THIS MACHINE's answers — replace when adopting
      scripts/
        run_evals.py              # runs cases in isolated workspaces; --ablation
  skills-meta/                    # maintenance data, outside every skill package
    evals/<skill>.cases.json      # machine-runnable cases
    evals/<skill>.md              # what each case guards + results history
    notes/<skill>.md              # PHASE: line, decisions, objections, retirement
```

Skills stay clean and shareable: evals and notes live outside every skill folder, including skill-builder's own. A skill published elsewhere gets a copy of its eval set bundled in; the master stays in `skills-meta/`.

## Credits

Built on ideas from Philipp Schmid's ["Don't Ship Skills Without Evals"](https://www.philschmid.de/testing-skills) (eval discipline, the capability-vs-preference split, description-as-trigger, ablation runs), [mattpocock/skills](https://github.com/mattpocock/skills) (the grilling frontier interview, the pruning triad), Anthropic's skill authoring docs (progressive disclosure), and Anthropic's work on long-running agents (the three failure buckets, structured state on disk, one unit of work per cycle, negotiating what *done* means before building, and the rule that a critic never sees the producer's reasoning).
