# The I/O contract

Every skill declares what it consumes, what it emits, and what it does when it cannot. An agent that loads a skill must be able to answer "what am I supposed to hand back?" without opening a second file.

## Where the contract lives

The contract goes in the SKILL.md **body**. This is not a style preference: the body loads into context whenever the skill activates, while files under `references/` load only when the model chooses to read one. A contract in a reference file is a contract that may never be read.

**Shape in the body, samples in `references/`.** The body carries the rows, the enumerated values, and the failure cases. A long output template or a filled-in example belongs in the skill's own `references/`.

A skill that produces an artifact **names it in the description**, in one clause: `Produces <path/shape>.` A parent agent reads only the description before deciding to delegate — an artifact it cannot see there is an artifact it will not ask for.

A skill intended for attachment to an agent **never sets `disable-model-invocation: true`.** Such a skill cannot be preloaded into a subagent, and whether a running subagent can invoke one is undocumented. Reserve that flag for skills the user starts by typing `/name`.

## Two densities — pick by who reads the output

| | Tier 1 — inline | Tier 2 — specified |
|---|---|---|
| **When** | The output is prose or behavior, read by the human in the conversation, in the same turn | Another agent, a script, or a later session reads it; or the skill writes a file |
| **Form** | The opening sentence names the input and the output. No separate section | A `## Contract` section carrying the four rows below |
| **Also required** | Failure behavior stated where it happens — a `## Boundaries` section counts | Enumerated values, one mechanical self-check, and a confidence flag whenever partial output is allowed |

The gate: **if anything other than the human in the conversation reads the output, it is Tier 2.** A Tier 1 skill that grows a file output becomes Tier 2 at its next refinement visit.

Never add a `## Contract` section to a Tier 1 skill. A section that restates the rules below it is duplication, and an empty one is a no-op. Both get deleted.

## The Tier 2 contract table

| | |
|---|---|
| **Input** | What must be present before work starts, and what a missing piece does. |
| **Process** | One line naming the path from input to output. Omit this row when the skill's workflow section IS the process. |
| **Output** | The exact artifact: path, sections or columns, and every value drawn from a fixed set. |
| **On failure** | Every way this ends without the full output, and what the skill emits in each case. |

Filling it — six rules:

1. **Every required input has one named outcome when it is absent.** Which outcome depends on the tier, because the tier is what says whether anyone is there to ask. Tier 1, a human is reading: ask once, then HALT. Tier 2, nobody to ask: never ask — emit `UNANSWERED: <what would answer it>` and halt, or proceed with the stated default and flag it.
2. **Enumerate every value the skill emits from a fixed set, where it emits it.** Write `verdict: pass | fail | blocked`, never "a verdict". A vocabulary the model invents at runtime is a different vocabulary every run.
3. **Partial output is allowed only with a flag.** `confidence_flag: normal | degraded | fallback` — `normal` means the full contract was met, `degraded` means met with a named caveat, `fallback` means the contract could not be met and what is emitted is a substitute. Degraded output with no flag is a lie.
4. **State one mechanical check the skill runs on its own output before emitting.** Mechanical means countable: a section list, a column count, a value present in the enumeration, a file that exists, a command that exits 0. "Check that it looks right" is not a check. A skill that cannot check its own output cannot promise its shape.
5. **A self-check is not verification.** It catches shape defects only — a missing column, an invented value. It cannot catch a wrong answer, because the context that produced the answer is grading it. When correctness matters, `long-run.md` §7 decides who verifies instead.
6. **Make the failure rows exhaustive before shipping.** For every Input row ask: missing, empty, malformed, or ten times larger than expected? Each answer becomes an On-failure row or a named default in Input. Enforce a required field by making the output impossible without it, not by asking for it in prose — a prose-level rule produces empty strings under pressure.

## Output that cannot be checked mechanically

Some outputs turn on judgment — writing quality, layout, tone. Write the rubric down anyway: name three to five weighted criteria, and attach a short example of a pass and a fail for each. A critic calibrated on examples converges on the author's taste; a critic told "make it good" converges on its own.

Subjective is not ungradable. Unwritten is ungradable.

## Prove the contract is unambiguous

Before the design goes to the user: hand the contract **alone** to a subagent and ask "following only this, what exactly would you produce?" Its answer differs from the intended artifact → the contract is ambiguous. Fix it and repeat.

This is the cheapest proof that the contract survives being read by something that was not in the room when it was written, which is the whole point.

When subagents are unavailable, substitute a cold re-read of the contract alone and say plainly that the substitute is weaker evidence — a reader who was in the room fills gaps it cannot see. Either way the Phase 3 gate records the disposition: **done**, **substituted** (naming the substitute), or **skipped**. A proof that quietly did not happen reads exactly like one that passed.

## Delegating to a subagent is the same contract

A skill that spawns a subagent writes that subagent's contract into its own body:

- one question, or one unit of work — never an open brief;
- the sources to search, in the order to search them;
- the return shape, with a size cap: "the answer and its source, five lines";
- the exact words for nothing found: `UNANSWERED: <what would answer it>`;
- the model tier, and how many run at once.

Granular criteria produce findings the caller can act on. Vague criteria produce a paragraph the caller has to interpret, and interpretation is where the shape is lost.

## Worked example — Tier 1

A response-compression skill. The whole contract is the opening sentence plus sections it already has:

> Respond terse like smart caveman — input is your own next response, output is that same response compressed. All technical substance stay. Only fluff die.

Enumerated values live where they are used (`lite | full | ultra`, with a default). Failure behavior lives in the section that names the five conditions which drop the style. What is never produced lives in `## Boundaries`. No `## Contract` section, no self-check line — for prose read by a human in the same turn, the sentence is the contract, and a table would restate three sections that already exist.

## Worked example — Tier 2

A multi-session codemod skill. In its SKILL.md body:

```
## Contract

| | |
|---|---|
| **Input** | Target paths, the pattern to replace, the replacement. Preconditions: clean version-control tree, and a test command that exits 0 today. Any missing → `UNANSWERED: <what would answer it>`, halt, write nothing. |
| **Output** | `run/sites.json`, one record per site: `path | before | after | verdict`. Plus `run/summary.md` with counts and a confidence flag. |
| **On failure** | Test command fails before starting → HALT, quote its output verbatim. Budget exhausted → emit swept sites, `confidence_flag: degraded`, name the unswept paths. A site that resists 3 attempts → `verdict: needs-human` naming what would unblock it. |

`verdict` is exactly one of: `migrated | skipped | needs-human`. `skipped` requires a reason; `needs-human` requires naming what would unblock it.
Self-check before emitting: every record has 4 non-empty fields; every `verdict` is in the enumeration; no `migrated` site still matches the old pattern; the record count equals the discovered-site count; the test command still exits 0.
```

An agent handed that knows the two files it must produce, the four fields, the three legal verdicts, the three ways it may end early and what to emit in each, and the five conditions it must satisfy before emitting anything. That is what "keeping exactly the expected output" reduces to in practice.

## Provenance

The four-row table, the enumerated verdict vocabularies, `confidence_flag: normal | degraded | fallback`, the register-instead-of-ask rule for unattended runs, and "enforce it in the model, not in a prompt" are this repo's own agent-contract patterns. Negotiating granular criteria before work starts, and the critic that never sees the producer's reasoning, come from Anthropic's long-running-agents work (2026). Nothing above requires either source to be readable: the rules stand on their own.
