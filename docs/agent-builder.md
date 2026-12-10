# agent-builder: guide

agent-builder turns a workflow spec into working agents. It writes one file per agent, an orchestrator that runs them in order, and a record of what was checked and what was not.

**It only works in Claude Code.** It writes Claude Code subagents into `.claude/agents/`.

## When to use it

Use it when you say things like:

- "build an agentic workflow"
- "turn this spec into agents"
- "I need an orchestrator agent"

Do not use it to build a skill (use skill-builder), to fix one existing agent file, or to write a normal script that calls a few services in order.

It only starts when you type `/agent-builder`. It never starts by itself.

## What it needs

- A workflow spec under `context/prompt/`. If you do not have one, it helps you write one first and stops for your approval.
- A `docker-compose.yml` with your data stores.
- Tests under `tests/` that pass today.
- A clean git working tree.

If something is missing, it stops before writing anything and tells you what is missing.

## How it works

**Phase A: write the spec** (skipped if you already have one)

1. You say what the workflow produces, what starts it, and what "done" means.
2. Each agent gets one job, described in one sentence. If it needs two sentences, it becomes two agents.
3. Every agent gets a full profile: Purpose, Input, Process, Output, Feedback loop, On failure, plus its skills.

**Phase B: build, one piece at a time**

It builds one unit at a time (an agent, the graph, runtime code, a contract or a test), checks it, and writes the result to the build record. If one unit fails three times, it marks it `blocked`, saves the error, and moves on. If the same failure happens in two different units, it stops the whole build.

## Build record

The build state is saved in `.claude/agents-meta/`, one pair of files per workflow:

| File | Who reads it | What it holds |
|---|---|---|
| `<workflow>.jsonl` | the agent | one line per built unit: `unit`, `kind`, `spec_section`, `verdict`, `attempts`, `doctrine` |
| `<workflow>.md` | you | counts by result, every blocked unit with its error, every missing skill, and a confidence flag |

If a build stops in the middle, it continues from the `.jsonl` file, not from the chat history.

The result of each unit is one of: `verified`, `unverified`, `extended`, `blocked`, `not-applicable`.
