# Template for a new skill

## File structure

```
.claude/skills/<name>/
  SKILL.md            # lean: frontmatter + behavior rules + workflow. Target under ~100 lines.
  references/         # only if needed: detailed expectations, examples, specs
    <topic>.md
  scripts/            # only if the workflow has deterministic steps worth scripting
    <step>.ps1 | .py
```

Do NOT create `references/` or `scripts/` when SKILL.md alone is enough. Empty structure is a no-op.

Test prompts and design notes do NOT go in the new skill, and not in skill-builder either — both stay clean and shareable. They live in `.claude/skills-meta/evals/<name>.md` (plus `<name>.cases.json`) and `.claude/skills-meta/notes/<name>.md`.

The notes file carries this shape, and it is also the build's state:

```markdown
PHASE: <0-6> | <what is not settled yet>        # first line; rewrite on every phase change. `PHASE: done` when finished.

# Design notes: <name>
## Decisions               # appended the moment each one settles
## Open frontier           # this round's unanswered questions; delete each as it settles
## Update <date>: <topic>  # one section per later visit
## Recorded objections     # Claude disagreed, user's call won
## Retirement condition     # what would make this skill unnecessary, and when to check
```

## SKILL.md skeleton

```markdown
---
name: <kebab-case, short, memorable — becomes /<name>>
description: >
  <What it does, in one sentence.>
  Use when <the exact words the user would type — quote 3-6 real trigger phrases>,
  or invokes /<name>.
  Do NOT use for <the nearest requests that look similar but must not trigger it>.
  Produces <path/shape>.                        # only when the skill emits an artifact
# Optional — makes the skill user-invoked only (/<name>); the model never auto-triggers it.
# Choose for heavyweight workflows or unreliable trigger words: reliability beats automation.
# Never set this on a skill meant to be attached to an agent: such skills cannot be
# preloaded into a subagent, and mid-run invocation there is undocumented.
# disable-model-invocation: true
---

<One sentence: what this skill makes the agent do. Tier 1 skills name the input and the output right here.>

## Contract         # Tier 2 ONLY — another agent, a script, or a later session reads the output
| | |               # Tier 1 (a human reads prose in the same turn): no such section; the sentence above IS the contract
|---|---|
| **Input** | <what must be present; what a missing piece does — ask once then HALT, or `UNANSWERED: <what would answer it>`> |
| **Output** | <exact artifact: path, sections or columns, every value drawn from a fixed set> |
| **On failure** | <every way this ends without the full output, and what is emitted in each case> |

Self-check before emitting: <one mechanical check — column count, section list, value in the enumeration, file exists, exit 0>

## Rules            # preference skills: behavior directives, every line a command
## Workflow         # capability skills: numbered phases, each with a clear exit condition
## State and resume # multi-session ONLY — the ledger path, its fields, and the four resume steps
## Boundaries       # when the skill turns off, exceptions, edge cases, stop conditions
```

Full guidance: `io-contract.md` for the Contract block, `long-run.md` for State and resume.

## Description formula

`what it does` + `use when: user's literal phrases` + `do NOT use when: nearest lookalike requests` + `produces: the artifact, when there is one`.

Write trigger phrases by asking the user: "what would you actually type when you want this?" Never invent phrases from the author's vocabulary.

Add the `Produces` clause for every skill that emits an artifact. A parent agent reads only the description before deciding to delegate — an artifact it cannot see there is an artifact it will not ask for.

## Style rules for the body

- Every line is a directive ("Always X", "Never Y", "Write A to B"). No "should", "recommended", "consider".
- Concrete Not/Yes example pairs beat paragraphs of explanation.
- One skill = one job. If the body describes two unrelated jobs, split into two skills.
- Numbered steps need exit conditions ("do not continue until...") or the model will drift past them.
- Target under ~100 lines. 500 is the wall — measured across a large public corpus, skills past it lose performance.
- Finish with the no-op pass: delete every line whose removal would not change the output.

## Ship checklist

Run every item against the written files at the end of Phase 4. Each is pass/fail — no judgment.

1. Frontmatter parses; `name` matches the directory; `description` is non-empty; no unknown keys.
2. The description states what it does, when to use it in the user's literal phrases, and when NOT to — plus `Produces` when it emits an artifact.
3. No hedging words in the body: `should`, `recommended`, `consider`, `might want`, `as needed`, `try to`, `now and then`.
4. The contract is present at the right tier. Tier 1: the opening sentence names input and output, and there is no `## Contract` section. Tier 2: a `## Contract` section with Input, Output, On failure, and one mechanical self-check line.
5. Every value drawn from a fixed set is enumerated where it is emitted.
6. Every path the skill mentions **outside a fenced example block** exists — each `references/` file, script, and data file. A dead path is a broken skill. Paths inside examples are illustrations, not references, and are exempt.
7. Every file under the skill directory is reachable from SKILL.md, directly or through a reference file SKILL.md names. No orphan files, no empty directories.
8. The horizon is recorded in the notes; every mechanism `long-run.md` marks required for it is present, **and every mechanism it does not mark is absent.**
9. Every numbered step has an exit condition; every loop has a cap and a named terminal state.
10. SKILL.md is under 500 lines — the measured wall. A count over ~120 carries a recorded reason in the notes. No surviving line fails "if I delete this, does the output change?".

A failing item is fixed before Phase 5. Behavior results measured on a structurally broken skill mean nothing.
