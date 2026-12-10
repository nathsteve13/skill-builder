# Working on this repo

This repo is a collection of agent skills in the Agent Skills format (https://agentskills.io).

## Layout

- `skills/<name>/SKILL.md` is the skill. Only files the agent needs go inside a skill folder.
- `skills-meta/evals/<name>.cases.json` and `<name>.md` hold the test cases and results.
- `skills-meta/notes/<name>.md` holds the design notes. One file per skill.
- `docs/` holds the longer guides for people.

## Rules

- The `name` in `SKILL.md` must match the folder name: lowercase letters, numbers and hyphens, 64 characters or less.
- Keep the `description` under 1024 characters.
- When you add a new skill, also add it to `.claude-plugin/marketplace.json` and to the table in `README.md`.
- Run `python .github/scripts/check_skills.py` and `python skills/skill-builder/scripts/run_evals.py --self-test` before you push.
- Write docs for people in simple, plain English.
