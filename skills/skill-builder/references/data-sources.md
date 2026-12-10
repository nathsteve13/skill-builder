# Live data sources (template)

Skills built in this project often read or change live systems. List them here so the build can prove every query against them BEFORE any skill file is written.

**This file holds only this project's answers.** The portable procedure for finding, probing and surveying data sources lives in `grounding.md`. Replace this file for your own project; the procedure stays the same.

Everything below is a claim to verify, never a current fact. Phase 0 probes each source again and rewrites the snapshot section with what it observed that day.

If the project has no live data sources, leave this file as it is. Phase 0 then records `Grounding: none required` or probes what it finds on its own.

## Services

| Service | What it is | How to connect | Tool / MCP server name |
|---------|-----------|----------------|------------------------|
| <name> | <what data it holds> | <URL, port, or command> | <tool name, if any> |

How to start them: `<command>`

## How to query

1. **First choice: a tool the agent already has** (for example an MCP server): `<tool>` exposes `<operations>`.
2. **Fallback: a command line** that works without the tool: `<command> "<query>"`

Never invent a third path. Only list paths you have run and seen work.

## Schema snapshot (<date>, probe before use)

<Main tables, labels, or collections, with rough counts. Write the date you observed them.>

## Safety

- Say which sources allow writes and which are read-only.
- For destructive queries (DELETE, DROP and similar), always show the query and get the user's OK first.
