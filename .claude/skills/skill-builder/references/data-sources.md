# Nathan's live data sources

Skills built for this project usually explore or act on these systems. Prove every query against them BEFORE writing skill files.

**This file holds only this machine's answers.** The portable procedure for discovering, probing, and surveying whatever sources a project has lives in `grounding.md`. Replace this file wholesale when adopting the skill elsewhere; the procedure survives that.

Everything below is a claim to verify, never current fact. Phase 0 re-probes and rewrites the snapshot section with the day's observed values.

## Services (docker-compose.yml, profile `research`)

| Service | What it is | Connect | MCP server name |
|---------|-----------|---------|-----------------|
| neo4j | Main knowledge graph (trading concepts) | bolt://127.0.0.1:7687, browser :7474, neo4j/tradingagents | `knowledge-graph` |
| neo4j-state | State graph (run state; empty as of 2026-08-10) | bolt://127.0.0.1:7688, browser :7475, neo4j/tradingagents | `state-graph` |
| postgres | Research DB (pipeline schema; rows empty as of 2026-08-10) | postgresql://research:research@127.0.0.1:5433/research | `postgres-research` |

Start them: `docker compose --profile research up -d` (needs Docker Desktop running).
Volumes are external: main KG on `tradingagents_neo4j_data`; state + postgres on `atlanteanagents_*` (old project name — do not "clean up" these volumes; they hold the real data).

## How to query

1. **First choice — MCP tools** (configured in `.mcp.json` at project root): `knowledge-graph` and `state-graph` expose get-schema / read-cypher / write-cypher tools; `postgres-research` exposes SQL tools. If the MCP tools are not loaded in the session, tell the user to restart the session and approve the project MCP servers.
2. **Fallback — Bash through the containers** (works without MCP):
   - `docker exec nathanagents-neo4j-1 cypher-shell -u neo4j -p tradingagents "<cypher>"`
   - `docker exec nathanagents-neo4j-state-1 cypher-shell -u neo4j -p tradingagents "<cypher>"`
   - `docker exec nathanagents-postgres-1 psql -U research -d research -c "<sql>"`

Never invent a third path (curl to :7474, ad-hoc drivers) — these two are proven.

## Schema snapshot (2026-08-10 — UNVERIFIED since; probe before use)

Re-probed 2026-08-11: all three containers `Exited (255)`, bolt refused the connection, and no `postgres-research` tools registered in the session. The counts below could not be refreshed and were left as-is rather than rewritten from memory. Treat every number here as a claim until a probe returns.


Main KG: ~1,350 nodes, all labeled `Entity` plus a subtype label — Concept (577), Action (148), Actor (121), Computeunit (119), Metric (111), Terminal (75), Mechanism (45), Equilibrium (41), Playertype (32), Instrument (28), Subcondition (24), Event (21), Strategy (10). ~2,400 relationships: COMPONENT_OF (1210), REQUIRES (345), CONTROLS (197), DRIVES (192), AFFECTS (158), YIELDS (111), ASSIGNS_PROBABILITY (76), COMBINES_INTO (48), RESPONDS_TO (44), TRANSMITS_VIA (35), HAS_TYPE (32), TRIGGERS (28), PEGS_TO (1).

Postgres tables (schema exists, 0 rows as of snapshot): compute_gaps, compute_results, data_gaps, knowledge_gaps, raw_data, run_log, state_kg_snapshots.

State graph: 0 nodes in the default database.

## Safety

- Passwords here are localhost-only dev defaults already visible in docker-compose.yml.
- Postgres MCP runs `unrestricted` (writes allowed) because skills may act on the data; every write still goes through the user's permission prompt. To force read-only: change to `--access-mode=restricted` in `.mcp.json` (and add `--read-only` to the neo4j servers).
- For destructive queries (DELETE, DROP, DETACH DELETE), always show the query and get the user's OK first.
