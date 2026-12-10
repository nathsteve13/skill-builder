# Grounding: learn the project's context before the interview

Phase 0 runs this before restating the idea. The Grill's questions are only as good as what you knew when you wrote them — an ungrounded interview asks the user for facts that were sitting on disk.

This file names no product. It describes how to *find* whatever context sources a project has. The answers for this machine live in `data-sources.md`: that file is replaceable, this procedure is not.

## 1. Scope the survey first

Name the context sources the idea could plausibly touch. Touches none → write `Grounding: none required` to the notes and go straight to the restatement. A skill that only changes how text is formatted gets no survey; surveying it is a no-op.

Never widen scoping to "survey everything". A full survey on an unrelated idea burns the round and teaches nothing.

## 2. Discover what exists

Four sources, in this order. Later sources correct earlier ones.

1. **The project's data-source manifest**, when it has one — this skill's slot is `data-sources.md`. Treat every line as a claim to verify, never as current fact: a manifest records what was true when it was written.
2. **Declared tool servers** — the project's MCP config, plus whichever servers the settings file enables.
3. **Declared services** — the container compose file, the environment file, or this project's equivalent.
4. **What actually registered this session.** Declared is not loaded. Compare the tools you actually hold against step 2's list.

## 3. Probe every in-scope source to one of five states

| State | Means | The fix |
|---|---|---|
| `live` | A tool exists and a real query returned | none — survey its structure |
| `down` | Declared and registered, service refuses the connection | ask the user to start the service; quote the verbatim error and the documented start command |
| `unregistered` | Declared, but no tool for it exists this session | restart the session and approve the server; check that server's own install |
| `unreadable` | Exists, but this session was denied access | ask the user to grant the path or tool; until granted it is a carried assumption, never a finding |
| `absent` | Not declared anywhere | the idea assumes a source this project does not have — a Grill question, not a fix |

Report the state, never a boolean. All five take different fixes, so collapsing them hides which one applies — a stopped service, an unloaded tool server, and a denied permission look identical from the outside and are repaired in three different places.

Never start, stop, or reconfigure a service on your own initiative. Reversible and low-risk is still an environment change the user did not ask for, and the state it produces is one nobody chose. The same applies in reverse: a source that probed `live` and then fails mid-session is reported the moment you notice, because every finding derived after that point is suspect.

Report a blocked write the same way, and report it when you hit it rather than at the end. A build whose state file cannot be written is a build that cannot resume, and the user needs that fact while there is still time to grant the path.

## 4. Survey structure by kind of store

Run this for every in-scope source that probed `live`. The product is background the interview can use, not a connection test.

| Kind | Survey |
|---|---|
| Graph | Node labels with per-label counts; relationship types with per-type counts; property keys on the in-scope labels; constraints and indexes; a few sample nodes per in-scope label |
| Relational | Tables; row count per table; column names and types for the in-scope tables |
| Document / object | Collections with counts; the field shape of one sample record |
| HTTP API | The endpoints the idea touches; one live call against one of them |
| File corpus | The tree; file counts; formats present |

Read-only queries only. A survey never writes.

**Read content, not only shape.** Counts, labels and file trees say what exists; they say nothing about what is inside. For every entity the new skill will actually act on, open at least one real record and read it. Counting 106 source files is not reading them, and the answer to "does this source have what the skill needs" is only in the text.

**Cross-read stores that describe the same subject.** When a project holds both a structured store and a text corpus over the same entities, it holds two accounts of them, and the two disagree. For each in-scope entity read the structure *and* retrieve the passage, then record every disagreement as a finding. Structure describes what someone wrote down; the text describes what is true. A design built on structure alone answers a question the domain never asked.

**State the domain question in the domain's own words before measuring it.** Then look at what the existing code implements. A gap between the two is a finding, not a definition — letting an existing function decide the question it is asked is how a measurement comes out confidently wrong.

**An empty store before the first run is expected, never evidence.** A state graph, a results table, or a cache is empty by design until something has run. Zero rows is a fact about timing, not about whether the skill is needed.

## 5. Refresh the manifest

A source probed `live` and the manifest carries a dated snapshot → rewrite that snapshot section with today's date and the values you observed. This is the only thing that stops a manifest decaying into fiction.

A source probed anything other than `live` → change nothing in the manifest except marking the snapshot unverified, with the date you tried. Never write a number you did not observe.

## 6. Hand the findings to the Grill

- Every finding becomes a **logged fact** at the closing gate, never a question. Facts you found are not the user's to answer.
- Every root node's recommendation **cites a grounding fact** where one exists. An uncited recommendation, when a citation was available, is a failure.
- Every root node **names one way the grounding complicates or contradicts the idea.** Nothing contradicts it → say so explicitly. This is where the interview gets its teeth: an empty store, a table with zero rows, or an existing skill that already does half the job are all things only the survey finds.
- An in-scope source that probed anything other than `live` **becomes a question**: start it, restart, or proceed on an explicitly-stale snapshot. That is a decision, so the user makes it.

## Boundaries

- **This file surveys structure. Phase 2's ground-truth step proves queries.** Phase 0 learns what exists and what shape it is in; the later step proves the exact queries the new skill will run. One owner each.
- **This file owns the procedure. The manifest owns the answers.** Nothing product-specific belongs here.
- Never write a directive into a skill from a stale or failed probe. It becomes a labelled assumption in the notes instead.
