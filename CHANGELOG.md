# Changelog

## 1.2.0 (2026-12-12)

- Added the context-anatomy skill. It turns one part of a real system into a playable isometric page, from the system's own files, with every number checked against its source.
- Added the full guide [docs/context-anatomy.md](docs/context-anatomy.md): every workflow, script, stage, check and stop reason.
- Added context-anatomy to `.claude-plugin/marketplace.json` and to the README.

## 1.1.0 (2026-12-11)

- Renamed the repo from `skill-builder` to `skill-collection`.
- Removed the caveman skill. It was written by someone else, so it does not belong in my collection.
- Updated the README for the two skills I have now, with a usage section for agent-builder.

## 1.0.0 (2026-12-11)

- Moved all skills from `.claude/skills/` to `skills/`, so any agent can find and install them.
- Added install steps for `npx skills`, the Claude Code plugin marketplace, and manual copy.
- Added `.claude-plugin/marketplace.json`.
- Added an MIT license.
- skill-builder now writes new skills into the skills folder of the agent you use, and keeps test cases and notes in `skills-meta/` at the project root.
- `run_evals.py` can run tests with Claude Code, Codex or Gemini CLI (`--runner`).
- `references/data-sources.md` is now a template. My own version moved to `skills-meta/data-sources.md`.
- Moved test cases and notes from `.claude/skills-meta/` to `skills-meta/`.
- New short README. The long guide moved to `docs/`.
