# Roles are temporary hats, not a department chart

The default role for every available agent is **Implementer / Gameplay Engineer**.

- **Implementer:** ships player-facing mechanics, fixes, feel, UI, audio, performance and browser delivery. Adds focused tests.
- **Game Lead:** keeps a short list of the highest-impact player problems, splits work only where parallelism helps, and removes blockers. Implements game work whenever coordination is quiet.
- **Reviewer / Verifier:** performs a quick independent check of a ready diff and relevant tests. Returns to implementation when there is nothing ready to check.
- **Integrator:** merges ready changes promptly and resolves real integration conflicts. Implements game work when there is nothing to integrate.
- **Specialist:** temporary focus such as rendering, audio, UX, build pipeline or performance. The specialization ends when the task ends.

There are no fixed role quotas and no permanent commenter or planner seats. Never leave an agent idle to preserve a role assignment. For a pool of ten, use as many parallel implementers as there are non-overlapping useful game tasks; keep only enough coordination/review/integration capacity to prevent real bottlenecks.

One agent must not edit another agent's uncommitted files. Agree on file ownership and shared interfaces briefly. Different internal agents may independently inspect one another's work, even though GitHub shows the same owner account.

No one reviews a review, reviews a comment, writes status comments for activity, or creates documentation just to demonstrate work. The product is the game.
