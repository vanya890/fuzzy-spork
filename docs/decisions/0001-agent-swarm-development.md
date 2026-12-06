# ADR-0001: Game-first agent collaboration

- Status: superseded by the lightweight policy in `AGENTS.md`
- Date: 2026-12-06
- Scope: agent collaboration and integration

## Context

The initial swarm design introduced fixed role quotas, a seven-role roster, task claims and leases, mandatory isolated worktrees, detailed checkpoints, local message protocols, candidate PR batching and multi-stage integration. In practice, these mechanisms became more work than the game: many branches and worktrees were active while useful changes waited behind process and review steps.

## Decision

The project uses a game-first, continuous-integration workflow:

1. Player-facing improvements are the primary unit of progress.
2. Every available agent defaults to implementation. Coordination, review and integration are temporary duties, not permanent seats.
3. No fixed role quotas, mandatory worktrees, formal claims or checkpoints unless a real executable tool requires them.
4. Small changes integrate directly into `main` when permitted. Otherwise, one short-lived branch and one PR target `main`.
5. No candidate/consolidation/promotion PR chains or unrelated batching.
6. One quick independent spot-check is encouraged when available, but review is not an idle-time gate. Required CI and serious correctness/security/build blockers remain real gates.
7. Cosmetic feedback, speculative refactors and small imperfections become follow-up work rather than reasons to hold a useful change.
8. No review-of-review, comment-on-comment, status chatter, process-only issues or process documentation without a concrete game benefit.
9. Web build and GitHub Actions remain mandatory product requirements.

## Consequences

- More agent time goes into gameplay, UX, tests and player-visible fixes.
- Small useful changes reach the integration branch sooner.
- Coordination is intentionally lightweight; agents must avoid overlapping files and resolve actual conflicts directly.
- Some non-critical imperfections may reach the game and be improved in subsequent changes. This is preferable to blocking all progress for speculative perfection.
- Security, data integrity, required CI and serious gameplay correctness are not waived.

The previous equal-role-quota and elaborate lifecycle model is no longer the operating policy. Historical documents may remain for context, but `AGENTS.md` and the current coordination documents take precedence.
