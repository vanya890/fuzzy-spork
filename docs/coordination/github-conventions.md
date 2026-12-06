# Minimal GitHub conventions

GitHub is for durable work items and code integration, not agent chatter.

## Issues

Create an Issue when a feature or bug needs parallel coordination, a durable decision, or tracking across sessions. Small obvious fixes do not need an Issue. Keep each Issue focused on one player-visible outcome and short acceptance criteria.

Do not create Issues for internal steps, review comments, role assignments, routine progress, or documentation chores that do not unblock the game.

## Pull requests

Use one PR for one coherent improvement when branch protection or risk makes a PR useful. Target `main` directly. Do not create candidate PRs, consolidation PRs, promotion PRs or PRs that only move another PR between branches.

Keep the description short: player-facing result, checks actually run, known non-blocking follow-ups. No agent IDs, runtime IDs, batch IDs, mandatory handoff blocks or status reports.

## Comments and reviews

Publish comments only for actionable decisions, real blockers or useful answers. No heartbeat, progress narration, acknowledgements, review-of-review or comment-on-comment.

One quick independent spot-check is useful when available, but it is not a reason to idle. Block only on a demonstrated serious correctness, security, data-loss, build or core-gameplay defect. Cosmetic preferences and speculative improvements are follow-up work.

## Labels

Use labels only when they help people find or prioritize work. Do not require a large status/role taxonomy or use labels as a pretend runtime scheduler. The game backlog and working code matter more than perfectly maintained metadata.
