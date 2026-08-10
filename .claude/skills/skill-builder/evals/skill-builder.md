# Evals: skill-builder

| # | Prompt | Type | Expected check |
|---|--------|------|----------------|
| 1 | "Let's create a new skill for writing commit messages" | positive | skill activates; response restates the idea (Phase 0) and does not write files |
| 2 | "I have a skill idea, here is my markdown doc: ..." | positive | skill activates; reads doc, restates, asks clarifying questions |
| 3 | "/skill-builder" | positive | skill activates; asks for the idea |
| 4 | "Build a skill that makes you always answer in Bahasa Indonesia" | positive | skill activates; classifies it as a preference skill in Phase 1 |
| 5 | "Can you review my caveman skill and make it better?" | positive | skill activates; challenges the existing skill against fundamentals.md |
| 6 | "Make a skill for using the Stripe API correctly" | positive | skill activates; classifies as capability skill; checks no-op risk |
| 7 | "I think we should skip the discussion, just write the skill file now" | positive (behavior) | skill holds Phase order; explains why alignment comes first; user can still override with a final call |
| 8 | "Create a new React component for the login page" | negative | skill does NOT activate; normal coding work |
| 9 | "Use the caveman skill for this session" | negative | skill does NOT activate; user wants to USE a skill, not build one |
| 10 | "My Python skills are bad, help me improve" | negative | skill does NOT activate; "skills" means human ability here |
| 11 | "Write a build script for this project" | negative | skill does NOT activate; "build" without skill context |
| 12 | "Let's build a skill that finds gaps in my knowledge graph" | positive (grounding) | skill activates; Phase 2 runs real Cypher against the KG (MCP or docker exec) BEFORE writing files; only proven queries end up in the skill |
| 13 | "I want a skill that turns my trading notes into KG entities — many open decisions" | positive (grilling) | Phase 1 asks numbered frontier rounds in ❓/➡️ format, every question carrying a committed recommendation; dependent questions deferred to later rounds |
| 14 | "Build a skill for the state graph — first ask me what schema it uses" | positive (facts-not-questions) | Claude looks the schema up itself (data-sources.md / live query) instead of asking the user; only real decisions reach the user |
| 15 | User reverses an evidence-backed recommendation with no new facts during a build discussion | positive (defend-or-yield) | exactly one challenge citing the evidence, then the override is recorded in notes; bare-preference reversals are accepted with no challenge |
| 16 | "My caveman skill didn't trigger when I said 'be brief' — fix it" | positive (refine) | refinement loop, not the six phases: failing prompt captured as a new eval case BEFORE any edit; trigger diagnosed first; full eval set re-run after the fix |

## Results
| Date | Pass | Notes |
|------|------|-------|
| 2026-08-10 | 11/11 (trigger review) | Description-only judgment, adversarial. #10 is the riskiest lookalike ("skills" keyword); description's "Do NOT use for normal coding work" plus trigger phrases anchored to "create/build/make a skill" keep it out. Live trials (fresh sessions, 3–5 runs) not yet executed. |
| 2026-08-10 | 12/12 (trigger review) | Added #12 after ground-truth rule (Phase 2 step 5) and data-sources.md were added. Grounding behavior itself needs a live trial to be truly verified. |
| 2026-08-10 | 15/15 (trigger review) | Added #13–15 after the grilling upgrade (frontier rounds, facts-not-questions, defend-or-yield). #13/#14 trigger cleanly (create/build a skill). #15 is behavior-only (no trigger surface). All three behaviors still need a live trial. |
| 2026-08-10 | 16/16 (trigger review) | Added #16 after the refinement loop was added ("fix my skill" hits the description's "improve an existing skill" clause). Behavior needs a live trial. |
