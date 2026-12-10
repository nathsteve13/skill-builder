# skill-builder: full guide

skill-builder helps you turn an idea into a skill that really works. It talks with you first, checks the idea against your project, and tests the skill after it builds it.

## Why it exists

If you ask an agent to "write me a skill", you get a nice-looking markdown file in about 20 seconds. But studies of public skills show that skills written this way are often worse than skills written by people. Some of them even make the agent worse, because every skill description uses tokens in every session.

So skill-builder makes the quick version hard to do. It asks you questions, checks facts in your real environment, keeps its opinion when you push back without a reason, refuses ideas that should not be built, and tests what it ships.

It also watches the cost. The expensive steps have limits:

- It checks if the agent can already do the job **before** writing anything. It runs the test, it does not guess.
- Each reference file is checked the same way before it is written.
- The number of test runs is decided and capped before testing starts.
- A test that can only pass because the skill invented the thing it looks for does not count as proof.

## The three questions about every skill

Before any file is written, every skill idea is sorted on three points. The answers decide what gets built and what does not.

### 1. Type: what is the skill for?

| | Capability skill | Preference skill |
|---|---|---|
| Teaches | Something the agent cannot do well alone, like a specific API, tool or process | Your way of working, like style, rules or habits |
| Written as | Facts and steps | Rules for behavior |
| Tested by | Checking the result | Checking the style |
| Gets old because | New models learn it, so it needs a "retire" test | Your preferences change over time |

### 2. Horizon: how long does the work last?

| Horizon | Meaning | What gets built |
|---|---|---|
| `one-shot` | Done in one answer | Nothing extra |
| `session-persistent` | Stays active for the whole chat, nothing saved to disk | Rules to stay on track, clear stop points |
| `multi-session` | The work continues in a later session | All of the above, plus a state file, a way to resume, and an independent check |

### 3. Contract tier: who reads the output?

| | Tier 1 | Tier 2 |
|---|---|---|
| Reader | You, in the same chat | Another agent, a script, a later session, or a file |
| Format | The first sentence says what goes in and what comes out | A `## Contract` table with Input, Output and On failure |

The rule is simple: **if anything other than you reads the output, it is Tier 2.** This matters most when an agent uses the skill. When you use a skill and it fails, you notice and ask again. An agent has nobody to notice.

### Examples

| Idea | Type | Horizon | Tier |
|---|---|---|---|
| "Always answer in short sentences" | preference | session-persistent | 1 |
| "Write commit messages my way" | preference | one-shot | 1 |
| "Use the Stripe API correctly" | capability | one-shot | 1 |
| "Review this diff and give findings to another agent" | capability | one-shot | 2 |
| "Migrate the whole test suite to pytest" | capability | multi-session | 2 |

## When it says "don't build this"

Saying no is a normal result. It happens when:

- **The impact is low.** The skill is rarely used or saves only a few seconds. Its description still costs tokens in every session, and many small skills make the agent worse.
- **The agent can already do it.** skill-builder runs the two most important prompts without the skill and grades the answers. If both are fine, it stops. If one is fine, it makes the skill smaller and tests again.
- **Nobody can say what the output is.** If you cannot say what you will have at the end, the idea is not ready yet.
- **The system is not reachable.** If the skill needs a live system that cannot be reached, it stops and tells you. It does not write rules from memory.

## The steps

| Step | What happens | Moves on when |
|---|---|---|
| **0. Understand** | Reads your idea, looks at your project and data sources, and explains the idea back to you | You say the summary is right |
| **1. Ask questions** | Asks questions in rounds. Each question comes with its own recommendation. Facts are looked up, not asked. | No open questions left, and the "can the agent already do it?" test is done |
| **2. Design** | Writes the description first (most skill failures are trigger failures), then the contract, then only the extra parts the horizon needs | (goes straight to step 3) |
| **3. You approve** | Shows you the full design, including every open disagreement | **You say OK.** This is the only approval step |
| **4. Build** | Writes the approved files and runs a 14-point checklist | All 14 points pass |
| **5. Test** | Sets the pass rule and the test budget first, then runs about 10 test cases | Every case has a result |
| **6. Final check** | Writes when the skill should be retired, and marks the build as done | Notes say `PHASE: done` |

You only need to act in three places: in step 0 (is the summary right?), in step 3 (do you approve?), and in step 5 if the test budget runs out.

## Learning from a video or a talk

You can say "learn from this YouTube transcript, then let's build a skill". A transcript is not like normal documentation. It has no headings, it is often one long line, and the most important point is often a side comment. So skill-builder reads it differently:

- **It reads the whole thing.** Searching only finds the places where the speaker named a topic, which are usually the least important parts.
- **It sorts each point** into principle, mechanism, setting, product feature, or evidence. Numbers like "keep files under 350 lines" are one team's choice, not a rule. They are written down as a choice someone must make.
- **It explains at three levels:** a full summary (so you can check it read the same thing), the key ideas ranked by what hurts most if you get them wrong, and the details you need to build.
- **It marks where each line comes from:** the document, your repo, or its own addition.
- **It checks if each idea fits your setup** before using it.

## Resuming a build later

Each skill has one notes file in `skills-meta/notes/`. The first line always looks like:

```
PHASE: 2 | write the description
```

To resume, skill-builder reads that file, tells you the current step, the decisions already made, and the open questions, then waits for you to confirm. It never asks again a question that the notes already answer.

## Fixing a skill that already exists

If a skill does not work well, skill-builder does not start from zero. It runs a short loop:

1. **Write a test first** that shows the problem.
2. **Find the type of failure.** Did not start at all? Fix the description. Started but gave the wrong output? Fix the contract. Lost track in a long session? Fix the horizon part.
3. **Ask only the questions** this fix needs.
4. **Make the smallest fix** that makes the new test pass, then run all the old tests again.
5. **Clean up** repeated, outdated or useless lines.
6. **Write a note** about what failed, what changed, and which test now covers it.

## How it behaves

- **It defends its opinion.** If you push back without new facts, it keeps its position and explains again, shorter. If its advice was based on a checked fact, it challenges your change once. You always have the final say, and its objection is saved in the notes.
- **It tests before writing.** A skill that uses a live system gets its queries tested on the real system before any file exists.
- **Every skill says what goes in and what comes out**, sized to who reads the output.
- **A self-check is not real verification.** A skill can check the shape of its own output, but not whether the answer is right. That needs a command with a clear pass/fail, or a reviewer that sees only the result.

## Honest testing

- **A test that only the skill can pass proves nothing.** Every test case has an `ablation_meaningful` flag. It is `false` when the test looks for the skill's own words or files, because the agent without the skill fails those by design. Only meaningful cases count as proof.
- **Cost is fixed before spending.** The pass rule, the number of runs, and the most important test case are written down before the first run. Going over the budget is your decision.
- **A run that did not finish is not a result.** A timeout is marked VOID and run again with more time. It is never counted as a failure.

## Data sources

The way to find and check data sources is in `references/grounding.md`. It does not name any product, so it works anywhere.

The details for your own project go in `references/data-sources.md`. It is a template. Fill it in with your own services and the queries you have tested. My own version is in `skills-meta/data-sources.md` as an example.

## Paths

skill-builder writes the new skill into the skills folder of the agent you are using:

- Claude Code: `.claude/skills/<name>/`
- Codex, Cursor, Gemini CLI, GitHub Copilot, OpenCode: `.agents/skills/<name>/`
- Or any folder you name

Test cases and notes go into `skills-meta/` in the root of your project.

## Test runner

`scripts/run_evals.py` runs the test cases. Each run uses a fresh temporary folder, so runs do not affect each other.

```bash
python <skills-dir>/skill-builder/scripts/run_evals.py --skill <name>              # with the skill
python <skills-dir>/skill-builder/scripts/run_evals.py --skill <name> --ablation   # without the skill
python <skills-dir>/skill-builder/scripts/run_evals.py --skill <name> --runner codex
python <skills-dir>/skill-builder/scripts/run_evals.py --self-test                 # check the runner itself
```

`--runner` can be `claude` (default), `codex` or `gemini`.
