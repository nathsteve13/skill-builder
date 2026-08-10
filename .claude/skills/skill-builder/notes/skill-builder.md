# Design notes: skill-builder

Built 2026-08-10 from discussion with Nathan.

## Decisions
- Two layers in one skill, on purpose: capability layer (the 6-phase build workflow) + preference layer (behavior rules: plain language, critical, defends positions). Gated tightly by the description so it never fires on ordinary coding work.
- Eval prompts for a new skill live in skill-builder's `evals/<name>.md`, NOT inside the new skill. Nathan's call: new skills stay clean; skill-builder keeps the prompts so it can re-test (regression + retirement) later.
- Disagreement rule: Claude holds its position under repetition or pressure; concedes only on new evidence or a shown flaw, and must state what changed its mind. Nathan's call wins, but Claude's objection gets recorded in these notes files.
- Agent-building (subagents) is OUT of scope for v1. Planned as a future extension or sibling skill.
- Sources learned from: Philipp Schmid "Don't Ship Skills Without Evals" (philschmid.de/testing-skills) + Anthropic skill docs. The "Architecting Agent Memory" video was a wrong paste — excluded.

## Update 2026-08-10 (same day): ground truth + MCP
- New rule (Phase 2 step 5): skills that act on live systems must prove every query/action against the real system BEFORE files are written. Nathan's requirement: "test it first, then write."
- `references/data-sources.md` documents the three docker services (main KG, state graph, postgres research) with schema snapshots and two proven query paths (MCP first, docker exec fallback).
- MCP: configured existing servers in `.mcp.json` instead of building custom ones (mcp-neo4j-cypher x2, postgres-mcp with `--with "mcp<2"` pin for a dependency conflict — both launch-tested on this machine). Building custom MCP servers was rejected as a no-op.
- Infra fix found during grounding: compose project rename (atlanteanagents → nathanagents) had orphaned the state-graph and postgres volumes; docker-compose.yml now pins them as external `atlanteanagents_*` volumes. Stray empty `nathanagents_*` volumes (created briefly on 2026-08-10) can be deleted manually.
- Verified state as of 2026-08-10: main KG populated (~1,350 nodes / ~2,400 rels); state graph 0 nodes; postgres schema present, all tables 0 rows.

## Update 2026-08-10 (evening): grilling upgrade
Source: mattpocock's grilling family (`grilling` = frontier interview engine; `grill-me` = bare wrapper; `grill-with-docs` = engine + domain-modeling docs capture), studied at Nathan's request after he used grill-with-docs at work.
- Phase 1 is now "Grill": design tree, frontier rounds, numbered ❓/➡️ questions each with a committed recommendation; facts fetched via tools/subagents (never asked of the user), non-blocking; done when frontier empty.
- Rule 3 is now defend-or-yield (aligned with .claude/GLOSSARY.md): one challenge only when reversing an evidence-backed recommendation; instant yield to bare preference.
- Closing gate added before Phase 3: every item dispositioned as resolved / logged fact / carried assumption.
- Rule 6 added: inline notes capture at crystallization; Phase 6 is now a final sweep.
- Phase 2 step 6 added: vocabulary check against .claude/GLOSSARY.md.
- Deliberately NOT copied from mattpocock: no `disable-model-invocation` (we keep auto-trigger with negative gating), no CONTEXT.md/ADR files (notes/ + GLOSSARY.md fill that role), and his no-evals approach (we keep evals — his repo ships none).
- Evals #13–15 added; trigger review 15/15.
- Incident: .claude/GLOSSARY.md was found deleted mid-session (existed earlier same day); restored verbatim with one fix — container name updated to `nathanagents-neo4j-1` after the compose project rename. If Nathan deleted it deliberately, remove it again plus the two references in SKILL.md.

## Update 2026-08-10 (night): refinement loop, invocation choice, pruning triad
Sources: Barry Zhang & Mahesh Murag "Don't Build Agents, Build Skills Instead" (refinement vision) and Matt Pocock "Building Great Agent Skills: The Missing Manual" (trigger/structure/steering/pruning checklist).
- New "Refining an existing skill" loop in SKILL.md: eval-first, trigger-first diagnosis, small grill, smallest fix + full regression re-run, pruning visit, inline note. Fixes the gap where the description promised "improve an existing skill" but the workflow only knew how to build from zero.
- Phase 2 step 1 now decides invocation mode (model-invoked vs `disable-model-invocation: true`); template frontmatter documents the option. Pocock's position adopted: user-invoked for heavyweight/unreliable-trigger skills.
- No-op pass widened to Pocock's pruning triad (duplication, sediment, no-ops) in SKILL.md step 7 and fundamentals #4; Phase 0's "ask about anything unclear" removed as duplication of the Grill.
- NOT adopted (out of approved scope): "leading words" steering in the template — candidate for a future refinement visit.
- Eval #16 added (refine path); trigger review 16/16. Live trial still pending for all post-trigger behaviors.

## Recorded objections
- None yet.

## Retirement condition
Mostly a preference skill → does not expire with model upgrades. Re-check when: (a) base Claude starts doing discussion-first skill design with defended positions unprompted, or (b) Nathan's discussion preferences change. The capability half (fundamentals + eval procedure) may thin out as official skill-creator tooling improves; compare occasionally.
