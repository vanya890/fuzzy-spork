# Ship small changes quickly

This is the only active coordination reference. The repository root `AGENTS.md` is authoritative.

## The path

1. Start from the latest `main`.
2. Implement one independently useful player-facing improvement on one short-lived branch.
3. Run focused tests and the relevant Web build/smoke check.
4. Open one PR directly to `main`. Keep the description to player benefit, implementation, checks and known non-blocking follow-ups.
5. If another agent is free, ask it to inspect the current diff. Do not wait indefinitely or require a formal GitHub approval from the same shared account.
6. Merge promptly when relevant checks pass and no serious blocker exists. Any agent may merge a teammate's PR.
7. Delete the short-lived branch when safe, then start the next useful improvement.

## Review standard

Only request changes for a demonstrated serious correctness, security, data-loss, build, crash or core-gameplay defect.

Do not block for cosmetic preferences, speculative refactors, optional polish, naming debates or minor imperfections. Record worthwhile ideas as follow-up changes. Never review a review, comment on a comment, or repeatedly inspect an unchanged diff.

## Branch policy

- `main` is the only integration branch.
- `develop` is deprecated. Do not create new branches from it, target PRs to it, or create promotion PRs from it.
- One coherent change = one short-lived branch and at most one PR.
- No candidate/consolidation PRs, branch chains, unrelated batching or process-only PRs.
- Main currently has no branch protection or required status checks. Still wait for the relevant workflow checks before merging; do not mistake the absence of protection for proof of correctness.
- The legacy `develop` branch is protected and has Node.js 22/24 required checks. That protection is not a reason to keep using it.

## Parallel work

Implementers own non-overlapping gameplay slices. When an agent has no implementation task, it can review a ready teammate PR or help integrate it. Reviewer and integrator are temporary hats; no fixed role allocation or minimum review count.

If blocked, state the exact blocker and switch to another useful task. Never leave the whole swarm waiting on one reviewer, one coordinator or one branch.
