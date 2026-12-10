# Fundamentals of a good skill

Checklist to judge every skill idea and every skill draft. Sources: Philipp Schmid — "Don't Ship Skills Without Evals" (philschmid.de/testing-skills), Anthropic skill authoring docs, and the user's own requirements.

## 1. Two types of skill — classify first

- **Capability skill**: teaches the agent to do something it cannot do reliably alone (a specific API, a tool, a workflow). Expires: as base models improve it becomes a no-op. Must have a retirement test (run evals with the skill unloaded; if they pass, retire it).
- **Preference skill**: injects the user's way of working — style, conventions, behavior. Does not expire with model upgrades, but rots when the user's real preferences drift from what is written. Must be re-checked against actual usage.

The type decides how you write it (capability = facts + procedures; preference = behavior directives) and how you test it (capability = outcome checks; preference = style checks).

## 2. The description is the trigger — #1 failure point

50%+ of skill failures are trigger failures. A vague description means missed triggers or false fires. Write the description in the words the user actually types ("make this shorter"), not the author's jargon ("token-efficiency optimization"). Real result from Schmid: rewriting one description from API terms to natural language fixed 5 of 7 failures alone. Every description states: what the skill does, when to use it, when NOT to use it.

## 3. Directives over passive info

Models follow commands, not implications. "Always use X" works; "X is recommended" gets ignored. Every line in the skill body must be an instruction.

## 4. Prune: duplication, sediment, no-ops

Three deletions keep a skill alive (Pocock's pruning triad):
- **Duplication**: a concept stated in two places drifts into two versions. Keep one source of truth.
- **Sediment**: material that accumulated across edits but describes decisions or systems that no longer exist. Refinement visits are when it gets caught.
- **No-ops**: if deleting a line does not change the output, it burns context and adds nothing. Delete it. This also applies at skill level — if the base model already behaves this way, the whole skill is a no-op. Settle that by **measuring** it before building, never by predicting it: the pre-build gate in `eval-guide.md`.

## 5. Right level of freedom

- Deterministic, step-by-step workflow → script or strict numbered checklist (low freedom, reproducible).
- Judgment work → prose directives (high freedom).
Wrong in either direction is a real failure: scripting judgment makes it brittle; prose for mechanical steps makes it inconsistent.

## 6. Expectation as the information layer

The SKILL.md body stays lean and directive. Detailed expectations — examples, specs, conventions, "what good looks like" — live in `references/` files loaded only when needed (progressive disclosure: unused detail costs ~zero tokens). At runtime the skill compares the current situation against the documented expectation and closes the gap.

## 7. Test before shipping — Schmid's 10 tips

1. Start with the description — fix trigger problems first; they cause 50%+ of failures.
2. Write directives, not passive info.
3. Include negative tests — prompts where the skill must NOT trigger.
4. Start small: 10–20 real prompts. Every real failure later becomes a new test case.
5. Grade outcomes, not paths — agents take unexpected but valid routes.
6. Isolate each run — clean workspace; context bleeding masks real failures.
7. Run repeated trials — behavior is probabilistic; look at consistency (pass^k), not peak luck (pass@k). Schmid says 3–5 on every case; here the count is **tiered by case class** (`eval-guide.md`), because a flat 3 across a full set is where the trial budget goes.
8. Test across harnesses if the skill will be used in more than one (Claude Code, Cursor, Gemini CLI...).
9. Graduate evals — once a capability eval hits ~100%, keep it as a regression test.
10. Detect retirement — run evals with the skill unloaded; if they still pass, the base model absorbed the value. Retire the skill.

Measured on a large public corpus: skills lift performance ~15% on average, human-written skills beat machine-written ones, and machine-written skills can score **net negative**. A skill-generating workflow therefore never ships its own output unreviewed — that is what the Phase 3 gate is for, and why it is the one gate that cannot be skipped.

## 8. Build only when impact is high

A skill that rarely fires or saves seconds has negative value — its description costs tokens in every session forever, and a loaded library of marginal skills measurably degrades the agent that carries it. A marginal skill is worse than neutral, not merely wasted. Judge impact on four things: does it fire often; does the value justify the tokens the work will cost; is there a bottleneck in the trajectory that will multiply cost and latency; and what does a wrong output cost, weighed against how easily anyone would notice. High cost plus hard discovery means narrow the scope or add a human gate. If impact is low, the correct recommendation is: do not build it.

## 9. Every skill declares its contract

A skill is judged on what it hands back. An idea that cannot say what the user will be holding when it finishes is not ready to build, and a skill whose output shape is unwritten produces a different shape every run — the most common form of "it did the work, but not what I wanted". This matters most exactly where it is hardest to notice: when *you* use a skill and it misfires you re-prompt it, but a skill attached to an agent has nobody in that loop, so the description and the contract carry the whole load alone.

Judge every draft on four things: what input it requires and what a missing piece does; what it emits, exactly; every value it emits drawn from a fixed set and enumerated; and one mechanical check it runs on its own output before emitting. The contract lives in the SKILL.md body, because the body loads whenever the skill activates while `references/` files load only if something opens them. A self-check catches shape, never correctness — the context that produced an answer cannot grade it. How to write one: `io-contract.md`.

## 10. The second axis: horizon

Type (§1) decides how a skill is written. **Horizon** decides how much scaffolding it needs: `one-shot` (finishes inside one response), `session-persistent` (stays active across the turns of one session, nothing on disk), `multi-session` (the work outlives the session). Long runs fail for three reasons: context is lost, compacted, or rotted; planning collapses into one half-finished attempt; and the model grades its own unfinished work generously.

So judge a `multi-session` skill on state held on disk in a structured ledger, a resume procedure that reads it, one unit of work per cycle, bounded cycles with named terminal states, enumerated stop conditions, and verification that is either mechanical or done by a context that never saw the reasoning. Judge a `one-shot` skill on the opposite: none of that is present. Scaffolding a skill that does not need it is a no-op (§4), not robustness. How to build it: `long-run.md`.

## 11. Leave a trail that can be queried

A skill's reasoning lives in a transcript, and a transcript answers one question at a time. The moment several runs exist, the useful questions are aggregate — how often did this verdict come out `UNANSWERABLE`, which inputs made it fall back, did last week's fix change anything — and prose cannot answer any of them. So judge every skill on what it leaves behind that a later query can read, and on the key that joins that record to the run it came from.

This is not a licence to add logging everywhere. A one-shot prose skill legitimately emits nothing, and a log on it is scaffolding the pruning pass deletes. But the answer is stated, not skipped: the failure mode is a family of skills built without anyone ever asking, which is how three skills ship with no trace at all and nobody notices until aggregate debugging is needed.
