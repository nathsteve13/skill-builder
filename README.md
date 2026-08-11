# NathanAgents — Skills

This repo contains custom [Claude Code skills](https://code.claude.com/docs/en/skills) under `.claude/skills/`. The main one is **skill-builder**: a meta-skill that turns an idea into a new, tested skill through discussion — not through blind generation.

## What skill-builder does

Invoke it with `/skill-builder` (or just say "let's create a new skill"). Input is your idea, either explained in chat or as a markdown doc. It then walks six phases:

1. **Intake** — restates your idea in its own words and confirms it understood you.
2. **Grill** — interviews you in rounds. The design is modeled as a *design tree*; each round asks every question whose prerequisites are already settled, numbered, and each question comes with the AI's own committed recommendation. Facts (anything findable in the repo, databases, or web) are looked up automatically — only real *decisions* are asked of you. Recommending **not** to build the skill is a valid outcome.
3. **Design** — description first (the trigger is where most skills fail), directives instead of passive info, the right freedom level (script vs prose), detailed expectations in `references/` files, a vocabulary check against the project glossary, and a no-op pass that deletes every line that doesn't change behavior.
4. **Align** — a closing gate lists every question and assumption with an explicit disposition, then the full design is presented for your explicit OK. This is the only approval gate.
5. **Build & Test** — writes the skill files, then tests them with ~10 positive *and* negative prompts. Test prompts live in `.claude/skills-meta/evals/` — outside every skill folder — so skills stay clean and shareable, and any skill can be re-tested later for regressions or retirement.
6. **Record** — decisions, objections, and a retirement condition go into `notes/`.

Two behaviors make it different from a typical AI assistant:

- **Defend-or-yield**: if you push back without new evidence, it holds its position and restates its strongest argument. It challenges an override exactly once when its recommendation was backed by a cited fact, and yields instantly when it was mere preference. Your call always wins — but its objection goes on record.
- **Test first, then write**: any skill that acts on a live system (a database, a knowledge graph, an API) must prove its queries against the *real* system before a single skill file is written.

## Data sources are changeable

`.claude/skills/skill-builder/references/data-sources.md` describes the live systems skills are grounded against. **This file is specific to this machine and is meant to be replaced.** In this repo it points at three local Docker services (two Neo4j knowledge graphs and a PostgreSQL research database, defined in `docker-compose.yml`, exposed to Claude through the MCP servers in `.mcp.json`).

To use skill-builder with *your* infrastructure:

1. Edit `references/data-sources.md` — list your own systems, how to connect, and one or two proven query paths (an MCP tool first, a CLI fallback second).
2. Update `.mcp.json` (or create your own) so Claude can query your systems directly instead of shelling out.
3. Keep the schema-snapshot section honest: date it, and re-verify at design time — the skill treats it as a hint, never as truth.

Nothing in the workflow itself depends on Neo4j or Postgres. The rule that matters is portable: *skills only contain directives that were proven against the real system, whatever that system is.*

## Layout

```
.claude/
  skills/
    skill-builder/
      SKILL.md                    # the workflow + behavior rules
      references/                 # fundamentals, template, eval guide, data sources
  skills-meta/                    # maintenance data, outside every skill package
    evals/<skill>.md              # test prompts + results, one file per built skill
    notes/<skill>.md              # decisions, objections, retirement conditions
```

## Credits

Built on ideas from Philipp Schmid's ["Don't Ship Skills Without Evals"](https://www.philschmid.de/testing-skills) (eval discipline, capability-vs-preference split, description-as-trigger), [mattpocock/skills](https://github.com/mattpocock/skills) (the grilling frontier interview and docs-as-exhaust), and Anthropic's skill authoring docs (progressive disclosure).
