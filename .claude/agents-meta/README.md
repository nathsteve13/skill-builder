# agents-meta

Build state for agentic workflows, deliberately parallel to `.claude/skills-meta/`.

`skills-meta : skills  ::  agents-meta : agents`

Written by `.claude/skills/agent-builder/`, one pair of files per workflow:

| File | Reader | Holds |
|---|---|---|
| `<workflow>.jsonl` | the agent | one record per built unit: `unit`, `kind`, `spec_section`, `verdict`, `attempts`, `doctrine` |
| `<workflow>.md` | the human | counts by verdict, every blocked unit with its failing output, every skill gap, the confidence flag |

The `.jsonl` is the resume point. A build that dies mid-run is picked up by reading it — never by
reading the transcript.
