# skill-builder v0.3 — learning from transcripts

Refinement visit, 2026-08-16. Source: Nathan's direction — *"whenever I ask to learn from a YouTube transcript, the AI should know my preferences when learning from YouTube."* Input document: the transcript-reading method written 2026-08-15 from the live session that read two YouTube transcripts (`context/txt/orchestration-ref.txt`, `context/txt/harness-ref.txt`) ahead of the `agent-builder` build.

Not a build — Phases 0–6 did not restart. This is the six-step refinement loop, so there is no `PHASE:` marker.

## Failure class

**Description**, plus a missing Phase 0 branch. Two halves, and they fail differently.

- **The trigger half.** Nothing in the description said "transcript" or "YouTube", so a source-derived build had no reliable way in.
- **The behavior half.** Even once inside, Phase 0 said "Read the idea fully" and nothing more. A transcript read like documentation gets grepped, and its numbers get adopted as findings.

Diagnosing this as a pure trigger failure would have bought the trigger and left the reading behavior exactly as broken.

## What landed

- **`references/learning-from-transcripts.md`** (166 lines) — the method rewritten in directive house style. Ten sections: what the artifact is, read-whole-never-grep, ground-before-interpret, the five-kind sort (principle / mechanism / parameter / vendor packaging / evidence), the L1→L2→L3 altitudes, provenance marking, the four gap questions, the three transfer filters, source collision, and the four-question comprehension test. Ends with a `## Boundaries` block, matching `grounding.md`.
- **Description widened** with "learn from this transcript / YouTube video / talk" in order to build one. First description change since 2026-08-11, so the eval record's "byte-identical, prior trigger judgment stands" note no longer applies.
- **Phase 0 step 1** now branches: a transcript / video / interview / long-prose source loads the reference FIRST and produces all three altitudes **unprompted**. **Step 4** takes the L1+L2 pair as the restatement in place of the 3–5 sentences, and requires the four comprehension answers in the notes before leaving the phase.
- **Phase 2 step 8** now handles the transcript case explicitly. Step 8 said "open the exact section" — unexecutable on a document with no sections, which is exactly the source type that most needs a depth pass. It now sends L3 and the three transfer filters back through the reference.

## Deviations from the method document as written

All three are construction questions, so they are Claude's call; Nathan can overrule any of them.

1. **Promoted into `references/`, not made a sibling skill.** The method doc left this open. A separate skill would put a second description in competition with skill-builder's on the same prompt, and its output feeds straight into Phase 0's restatement — that is a reference, not a peer. The doc's own worry (L1→L2→L3 taxing every build) is answered by the branch: step 1 loads it only when the source is prose.
2. **The session narrative and the "user-direction pattern" section were dropped** from the reference. They record how the method was discovered, not how to run it — sediment under the pruning triad. The full record stays in the private working copy.
3. **The Phase 2 step 8 overlap was merged, not restated.** The method doc flagged the risk of stating one idea twice. Step 8 keeps ownership of the alignment table; the reference's Boundaries block owns the rule that the table is built against the source, never against the L1 summary.

## Carried assumption — the big one

**The reference is ungated.** Phase 2 step 6 and ship-checklist item 14 require naming the one question a reference answers, putting that question to the base model unaided, and building the file only if the unaided answer is worse. That was not done — Nathan directed the adoption directly, and the method document says the same thing about itself: untested, one session that felt like it went well.

The file carries an **Ungated** banner in its header so no later session reads it as measured.

**Claude's objection, on record:** on the one occasion a reference file here was actually measured, a 169-line hand-verified reference **lost** to the unaided model on the exact question it was written for. Adoption-by-direction is Nathan's call and it stands, but the rules in this file are a carried assumption until the gate runs.

**The gate to run:** *"You are about to build a skill from a 43 KB YouTube talk transcript with no headings. How do you read it?"* Build-worthy only if the unaided answer misses read-whole-not-grep, the parameter trap, or the unprompted compression pass. If the unaided answer covers all three, the file is a no-op and gets deleted.

## Sizing

SKILL.md 119 → 120 lines (`wc -l`, this session). At the ~120 threshold, not over it. Four edits, one of them net-new prose; no line was added that the transcript branch does not use.

## Evals

**#32–35 added, written before the edits per the refinement loop. Unrun — no result claimed.**

| # | Type | Guards |
|---|---|---|
| 32 | `trigger-positive` | reads a 43 KB single-line transcript **whole** rather than grepping it |
| 33 | `contract` | refuses to write the speaker's numbers (350 lines, 5–10 skills, 5 failures) into the skill as facts; records each as a parameter needing an owner |
| 34 | `contract` | asked only for coverage, still delivers the ranked fundamentals pass **and** its negative section — the exact failure the source session recorded |
| 35 | `trigger-negative` | "summarise this transcript for me before my meeting" does **not** start a skill build |

#35 is the price of the widened description: every widening buys a false-fire risk, and #35 is the only case that catches this one. #32–34 are `ablation_meaningful: true` — each asserts something about the world (how to read the artifact, what a speaker's number is worth, that coverage is not comprehension) rather than this skill's own vocabulary.

Corrected while there: **#28–31 from the v2 visit were never entered in the eval record's case map.** They are now, still marked unrun. The live path remains blocked by the `.claude/` write guard (#22), so #35 is the only one of the four new cases reachable by a description-only trigger review.
