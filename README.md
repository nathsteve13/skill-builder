# NathanAgents — skill-builder

A meta-skill for [Claude Code](https://code.claude.com/docs/en/skills) that turns an idea into a new, tested skill **through discussion rather than blind generation.**

The problem it solves: asking an agent to "write me a skill" produces a plausible markdown file in about twenty seconds. Measured across a large public corpus, machine-written skills underperform human-written ones and can score **net negative** — they burn description tokens in every session and give nothing back. skill-builder exists to make the twenty-second version impossible: it interviews you, grounds every claim against your actual environment, defends its positions, refuses to build ideas that shouldn't exist, and tests what it ships.

The second problem, which shows up later: a process that is right in every step and still costs more than the result is worth. So the expensive parts are gated and budgeted. **Whether the base model already does the job is measured before anything is written, not predicted.** Reference files are gated the same way. Trials are declared and capped in advance, and a check that can only pass because the skill invented the thing it looks for is disqualified as evidence.

```
/skill-builder                    # or just: "let's create a new skill"
/skill-builder my-idea.md         # or point it at a doc
"learn from this YouTube transcript, then let's build a skill"   # a source, not an idea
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
- **Base-model no-op** — Claude already does this without the skill. This one is **measured, not predicted, and measured before any file is written**: the two prompts that best represent the skill's core job are run unaided, once each, and graded against a standard written down first. Acceptable answers to both → stop and recommend not building. Acceptable to one → the skill's real scope is the other half, so narrow it and re-run the gate. A confident prediction about what the base model can do is a guess about a system you can simply run, and it has been wrong in both directions.
- **Unnamed output** — an idea that cannot say what you'll be holding when it finishes isn't ready. This is the single most common cause of "it did the work, but not what I wanted."
- **Unreachable ground truth** — a skill that acts on a live system that can't be reached. It stops and tells you rather than writing directives from memory.

The same test applies one level down, to files rather than skills. A `references/` file is the largest authoring cost in a build, so **each one is gated before it is written**: name the single question it exists to answer, put exactly that question to the base model without it, and build the file only if the unaided answer is worse. An untested reference file is recorded as a carried assumption, not a fact.

---

## The workflow

```mermaid
flowchart TD
    IDEA["your idea — in chat, as a markdown doc,<br/>or a talk / YouTube transcript to learn from"] --> P0
    P0["Phase 0 · Intake and ground<br/>a prose source gets read whole, at three altitudes<br/>scope the survey · probe environment, repo, notes<br/>restate the idea AND the grounding"]
    P0 -->|you confirm the restatement| P1
    P1["Phase 1 · Grill<br/>6 root nodes: type · impact · no-op risk<br/>contract · horizon · observability<br/>frontier rounds, each carrying a recommendation"]
    P1 -->|low impact · unreachable system| STOP["recommend NOT building,<br/>and say why"]
    P1 -->|the no-op root node, answered by running it| GATE{{"pre-build ablation gate<br/>2 core prompts run unaided,<br/>before any file exists"}}
    GATE -->|base model handles both| STOP
    GATE -->|the gap is real · frontier empty| P2
    P2["Phase 2 · Design<br/>description → contract → durability → directives →<br/>freedom level → gated references → ground truth → prune"] --> P3
    P3["Phase 3 · Closing gate, then align<br/>every item dispositioned as resolved,<br/>logged fact, or carried assumption"]
    P3 -->|changes wanted| P2
    P3 ==>|YOUR EXPLICIT OK — the only approval gate| P4
    P4["Phase 4 · Build<br/>write the approved files, then run the<br/>14-item mechanical ship checklist"]
    P4 -->|an item fails| P4
    P4 -->|zero failing items| P5
    P5["Phase 5 · Test<br/>threshold, trial budget and gate case declared first<br/>4 case types, isolated per run, trials tiered by class"] --> P6
    P6["Phase 6 · Final sweep<br/>retirement condition and its trigger<br/>notes set to PHASE: done"]
```

| Phase | What happens | Exit condition |
|---|---|---|
| **0 · Intake and ground** | Reads the idea — and if the idea came from a transcript, reads it the way a transcript has to be read (below) — then **surveys your environment before restating it** — discovers which context sources the project has, probes each to `live` / `down` / `unregistered` / `unreadable` / `absent`, and surveys the structure of the live ones. An interview built only on your prose asks you for facts that were sitting on disk. | you confirm the restatement |
| **1 · Grill** | Interviews you in rounds. The design is a *tree*; each round asks the whole frontier — every question whose prerequisites are settled — numbered, each with a committed recommendation. Facts are looked up, never asked. Every recommendation cites a grounding fact where one exists, and every root node must name one way the grounding complicates the idea. **The no-op root node is settled by running the pre-build ablation gate, not by arguing it** — two unaided runs, before a single file exists. | the frontier is empty and the gate cleared |
| **2 · Design** | Description first (the trigger is where most skills fail), then the I/O contract written into the skill's **body**, then only the durability the horizon actually requires. Then directives over passive info, the right freedom level, expectations pushed into `references/` — **each such file gated against the base model before it is authored** — ground truth proven against the real system, and a pruning pass. | — (flows into the gate) |
| **3 · Closing gate, then align** | Every question, finding and assumption gets an explicit disposition: **resolved**, **logged fact**, or **carried assumption**. Then the full design — contract included, exactly as it will appear — goes to you. | **your explicit OK.** The only approval gate |
| **4 · Build** | Writes exactly the files the approved design named. Then runs a 14-item mechanical ship checklist: dead reference paths, hedged directives, contract at the wrong tier, unenumerated values, orphan files, scaffolding the horizon didn't ask for, numbers nobody observed, reference files nobody tested. | zero failing items |
| **5 · Test** | The pass threshold, the trial budget and the one gate case are declared **in writing before the first run**. Then ~10 machine-runnable cases across four types — `trigger-positive`, `trigger-negative`, `contract`, `resume` — each run in an isolated workspace, with the trial count **tiered by case class** rather than flat. The unloaded run covers the cases where it can mean something. A failing case is fixed at most 3 times, then labelled PASS / PASS-degraded / BLOCKED. Every label is reported. | every case carries a label, inside the budget |
| **6 · Final sweep** | Confirms carried assumptions and objections are on record, then writes the retirement condition **and the trigger for checking it** — next refinement visit or next model upgrade, whichever comes first. Walks the resume path as a cold reader before closing. | notes set to `PHASE: done` |

### When the idea came from a talk, not from you

Say "learn from this YouTube transcript, then let's build a skill" and Phase 0 switches intake modes before it reads a word of the source. A transcript is not documentation, and reading it like documentation fails in specific, repeatable ways: there are no headings to navigate, the file is often a **single line** of text so any tool that assumes line structure lies about its shape, emphasis is carried by repetition rather than formatting, speech recognition mangles every proper noun, and the load-bearing sentence is usually an aside that matches no keyword search for any of the document's nominal topics.

So the rules invert:

- **Read the whole thing. Never grep it.** Search works when structure predicts where an answer lives. Here it doesn't, so a keyword search returns the passages where the speaker *named* a topic — systematically the shallowest ones. The cost is stated up front, and a source too large to read whole is named as skipped rather than sampled in silence.
- **Sort every passage into one of five kinds** — principle, mechanism, parameter, vendor packaging, evidence — because they have completely different shelf lives. The parameter row is where the damage happens: "keep files under 350 lines", "5–10 skills, don't go wide", "open the breaker after 5 failures" read as findings and are one team's calibration. They are recorded as *a choice someone must own*, with the speaker's value as one datapoint, never adopted as fact.
- **Three altitudes, unprompted.** L1 coverage (faithful, complete, in your language — its job is letting you check you both read the same document), then L2 fundamentals (ranked by *what kills you first if you get this wrong*, not by what the speaker spent longest on, and carrying two negative sections: what only *looks* fundamental, and what the document doesn't give you), then L3 mechanism (buildable without going back to the source). Going straight to L3 skips the alignment check and is how you build a confident wrong thing; stopping at L1 is coverage with no judgment. **Complete knowledge is not the important knowledge** — the compression pass runs on its own rather than waiting to be pushed to it.
- **Provenance on every line**: the document said this / the repo says this / this is my extension. Expect a third of an L3 pass to be extension. An unmarked extension becomes a documented fact one session later and then gets cited as if the source backed it.
- **Three transfer filters before adopting anything.** Does the mechanism even exist on this platform (a framework's "orchestration vs choreography" choice collapses to one option without an event bus)? Does it assume a *deterministic* component (retry budgets and circuit breakers were designed for services that return the same answer on retry — an LLM returns a different one, so a retry budget with no quality gate launders a bad answer into an accepted one)? And would a better model make it unnecessary?
- **A comprehension test before leaving the phase.** What failure mode is the speaker defending against — not what pattern they recommend? Which numbers are parameters needing an owner? Name one thing the document doesn't cover that this build will hit, and one thing that doesn't transfer here. Any of the four unanswerable means you summarized rather than learned.

Phase 2's depth pass sends the same reference back for L3 and the transfer filters, because "re-read the exact section" — the instruction for a spec — is unexecutable on a document with no sections.

**This reference is ungated, and says so in its own header.** Every other reference file in this repo had to beat the base model on the one question it exists to answer before it was written. This one was adopted on the strength of a single session that went well, at the maintainer's direction, so its rules are recorded as a carried assumption rather than a measured fact — with the gate question written down, in the file's own header, for whoever runs it.

### The gates

Three places the workflow stops and waits for you, and nowhere else: **you confirm the restatement** (Phase 0), **you give an explicit OK on the design** (Phase 3), and — during testing — **the trial budget runs out** (Phase 5), which is your call to extend, not the builder's. One further gate needs nobody: **the ship checklist passes** (Phase 4), mechanically. After the Phase 3 OK it builds without asking again.

### Resuming an interrupted build

The notes file is the build's state, not just its history — **one file per skill, never one file covering several.** It carries a `PHASE:` first line, capped at 200 characters and holding only the phase and the single next action, plus an `## Open frontier` section; both are rewritten as things settle, and past ~500 lines an append summarises older sections instead of stacking onto them. That file is read under the worst conditions there are — a cold session with no memory of the build — so a marker nobody can scan is a build nobody resumes. With those limits, a build can span days:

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
- **Ablation comes first, not last.** The unaided run happens *before* the build, where its answer can still stop the work. Running it only at the end means paying for the whole skill and discovering afterwards that it wasn't needed — which is exactly what a full build here cost once. Passing without the skill is the retirement signal; behavior identical in both runs is a no-op to delete.

## Measurement that can't flatter itself

Evals are the expensive half of the process and the easiest half to fake, so three rules constrain them.

**A check that can only pass with the skill loaded proves nothing.** Every case carries an `ablation_meaningful` flag, and it is `false` whenever the check asserts the skill's own vocabulary or its own artifacts — a ledger file only this skill writes, a status token only this skill invents, a field name from its own contract. An unaided model scores zero on those *by construction*, which reads as a landslide win and measures nothing. Only meaningful cases may be cited as evidence a skill earns its keep, and a report that omits the distinction is not a valid ablation. The real test is whether the skill asserts something true about the **world** — a URL, a value, a refusal to touch a protected file — that the base model gets wrong.

**Cost is declared before it is spent.** The pass threshold, the trial budget and the single case designated as the gate — the one that, failing, withholds the skill — go into one written block before anything is spawned. A threshold chosen after seeing the results is not a threshold, and a standard with no ceiling next to it is a process that can spend without limit. Trials are tiered from there: the gate case earns `pass^3`, other contract cases run once and escalate to three only on a failure, trigger cases run live only when the free description-only review was ambiguous. Going over the declared budget is a decision that belongs to you.

**A run that didn't finish is not a result.** A timeout is recorded VOID and re-run at a higher limit, never written down as a failure — the difference between "the skill got it wrong" and "the process was killed" is the difference between two opposite fixes. Heavy cases are calibrated once to learn their real duration before any batch, and run in the foreground one trial at a time. Nothing is recorded as a cause unless it was actually displayed; anything else goes in as `cause unknown`. Backgrounded eval runs have been killed with no output and no established cause, and that stays written down as an open defect rather than a solved one — two confident explanations for it were published and both turned out to be wrong.

## Data sources are changeable

The *procedure* is portable and names no product: `references/grounding.md` covers how to discover a project's context sources, probe each to one of five states (they take different fixes — a stopped service, an unloaded tool server, and a denied permission look identical from outside and are repaired in three different places), and survey structure by kind of store: graph, relational, document, HTTP, file corpus.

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
        skill-template.md         # the skeleton + the 14-item mechanical ship checklist
        eval-guide.md             # pre-build gate, case types, regex-first asserts,
                                  #   trial budget + tiers, void protocol, ablation
        learning-from-transcripts.md   # reading a talk/YouTube source: read whole, five-kind
                                  #   sort, L1→L2→L3, transfer filters (ungated — see header)
        data-sources.md           # THIS MACHINE's answers — replace when adopting
      scripts/
        run_evals.py              # runs cases in isolated workspaces; --ablation, --self-test
  skills-meta/                    # maintenance data, outside every skill package
    evals/<skill>.cases.json      # machine-runnable cases, each flagged ablation_meaningful
    evals/<skill>.md              # what each case guards + results history
    notes/<skill>.md              # PHASE: line, decisions, objections, retirement
```

Skills stay clean and shareable: evals and notes live outside every skill folder, including skill-builder's own — one notes file per skill. A skill published elsewhere gets a copy of its eval set bundled in; the master stays in `skills-meta/`.

The harness checks itself too. `run_evals.py --self-test` spawns nothing and guards the reporting path: on a partially-failing case it must print the trial that *failed*, not trial zero. That defect once turned a timeout into a column of `ok` lines, and silently corrupted every result table the harness had produced.

## Credits

Built on ideas from Philipp Schmid's ["Don't Ship Skills Without Evals"](https://www.philschmid.de/testing-skills) (eval discipline, the capability-vs-preference split, description-as-trigger, ablation runs), [mattpocock/skills](https://github.com/mattpocock/skills) (the grilling frontier interview, the pruning triad), Anthropic's skill authoring docs (progressive disclosure), and Anthropic's work on long-running agents (the three failure buckets, structured state on disk, one unit of work per cycle, negotiating what *done* means before building, and the rule that a critic never sees the producer's reasoning).
