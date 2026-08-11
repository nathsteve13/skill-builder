# How to test a new skill

Testing happens in Phase 5, after building. The test prompts are stored in `.claude/skills-meta/evals/<name>.md` — outside every skill folder, so skills stay clean and shareable while skill-builder can still re-test any skill later (regression and retirement checks). Exception: when a skill is published outside this repo, copy its eval set into the skill (`<skill>/evals.md`) so it ships with its proof; the master copy stays in skills-meta.

## 1. Write the prompt set (~10 prompts)

- **6–7 positive prompts**: the skill MUST trigger and produce a correct outcome. Use realistic phrasings, including indirect ones ("this is too long" for a brevity skill, not only "use brevity mode").
- **3–4 negative prompts**: the skill must NOT trigger. Pick the nearest lookalikes — requests that share keywords with the description but mean something else.
- For each prompt, declare the expected check BEFORE running: a string/regex that must (or must not) appear, a file that must exist, a command that must exit 0, or a one-line judge question if the check is subjective.

Format for `evals/<name>.md`:

```markdown
# Evals: <name>

| # | Prompt | Type | Expected check |
|---|--------|------|----------------|
| 1 | "..."  | positive | output contains X / file Y created |
| 8 | "..."  | negative | skill does not activate; normal answer |

## Results
| Date | Pass | Notes |
|------|------|-------|
```

## 2. Run the checks

Minimum (always do): **trigger review** — for each prompt, read only the new skill's description and judge honestly: would this description fire on this prompt? Argue the negative case adversarially. Fix the description until all 10 judgments are right.

Better (do when possible): **live trials** — run each prompt in a fresh session so no context bleeds between runs:

```powershell
claude -p "<prompt>" 
```

Grade the outcome against the declared check — never grade which path the agent took. Behavior is probabilistic: run important cases 3–5 times and look at consistency (pass every time), not best-of luck.

## 3. After the run

- A failed prompt → fix the skill (usually the description), re-run that prompt.
- A real-world failure reported later → add it as a new prompt to the eval file first, then fix.
- Record every run under `## Results` with date and pass count.
- **Retirement check** (capability skills): occasionally re-run the positive prompts with the skill temporarily moved out of `.claude/skills/`. If they pass anyway, the base model absorbed the value — recommend deleting the skill.
