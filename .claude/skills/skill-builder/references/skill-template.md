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

Test prompts and design notes do NOT go in the new skill, and not in skill-builder either — both stay clean and shareable. They live in `.claude/skills-meta/evals/<name>.md` and `.claude/skills-meta/notes/<name>.md`.

## SKILL.md skeleton

```markdown
---
name: <kebab-case, short, memorable — becomes /<name>>
description: >
  <What it does, in one sentence.>
  Use when <the exact words the user would type — quote 3-6 real trigger phrases>,
  or invokes /<name>.
  Do NOT use for <the nearest requests that look similar but must not trigger it>.
# Optional — makes the skill user-invoked only (/<name>); the model never auto-triggers it.
# Choose for heavyweight workflows or unreliable trigger words: reliability beats automation.
# disable-model-invocation: true
---

<One sentence: what this skill makes the agent do.>

## Rules            # preference skills: behavior directives, every line a command
## Workflow         # capability skills: numbered phases, each with a clear exit condition
## Boundaries       # when the skill turns off, exceptions, edge cases
```

## Description formula

`what it does` + `use when: user's literal phrases` + `do NOT use when: nearest lookalike requests`.

Write trigger phrases by asking the user: "what would you actually type when you want this?" Never invent phrases from the author's vocabulary.

## Style rules for the body

- Every line is a directive ("Always X", "Never Y", "Write A to B"). No "should", "recommended", "consider".
- Concrete Not/Yes example pairs beat paragraphs of explanation.
- One skill = one job. If the body describes two unrelated jobs, split into two skills.
- Numbered steps need exit conditions ("do not continue until...") or the model will drift past them.
- Finish with the no-op pass: delete every line whose removal would not change the output.
