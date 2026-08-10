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
- **No-ops**: if deleting a line does not change the output, it burns context and adds nothing. Delete it. This also applies at skill level — if the base model already behaves this way, the whole skill is a no-op.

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
7. Run 3–5 trials per case — behavior is probabilistic; look at consistency (pass^k), not peak luck (pass@k).
8. Test across harnesses if the skill will be used in more than one (Claude Code, Cursor, Gemini CLI...).
9. Graduate evals — once a capability eval hits ~100%, keep it as a regression test.
10. Detect retirement — run evals with the skill unloaded; if they still pass, the base model absorbed the value. Retire the skill.

## 8. Build only when impact is high

A skill that rarely fires or saves seconds has negative value — its description costs tokens in every session forever. If impact is low, the correct recommendation is: do not build it.
