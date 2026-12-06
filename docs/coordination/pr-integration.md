# Fast integration

The purpose of integration is to get useful game improvements into players' hands. A PR is a delivery mechanism, not a ceremony.

## Default path

1. Prefer a small, non-conflicting commit directly on `main` when repository permissions allow.
2. If branch protection requires a PR, create one short-lived branch from current `main` and one PR targeting `main`.
3. Keep the PR to one coherent improvement. Do not stack branches, create a candidate PR plus a consolidation PR, or route changes through `develop`.
4. Run the smallest relevant tests, then required CI. Include a short description and actual test results.
5. Merge as soon as required checks pass and there is no demonstrated serious blocker. Delete the temporary branch after successful integration when safe.

## Review

- One independent spot-check is useful when another agent is immediately available. It is not a reason to leave an agent idle.
- The author checks their own diff and runs relevant tests. If no independent reviewer is available promptly, do not wait indefinitely; follow repository permissions and required checks.
- Review the implementation and player impact, not the review process.
- No review-of-review, comment-on-comment, approval chains, review quotas, repeated review of unchanged code, or cosmetic blocking.
- Block only for a reproducible serious defect: broken build, security issue, data loss, broken core gameplay, or a correctness problem that invalidates the change.
- Non-blocking improvements belong in a follow-up commit/PR. Do not hold a working improvement hostage to speculative polish.

## CI and merge

- Never claim a check passed unless it ran on the relevant commit.
- Fix failures that are relevant to the change. A known unrelated flaky check should be reported precisely; it must not silently become a blanket excuse to stop unrelated work.
- Never bypass required CI, branch protection or a confirmed serious defect.
- Merge each ready change immediately. Do not wait for unrelated PRs or artificial batches.
- No second PR merely to promote a change from `develop` to `main`. `main` is the integration target unless repository protection makes this impossible.

## When to create a PR

Use a PR for a meaningful isolated feature, a risky/cross-cutting change, or when branch protection requires one. Do not create a PR for a one-line typo, a trivial local fix, a process manifesto, or to transfer an existing PR's contents elsewhere.

A useful PR description is short: what changed, why it improves the game, tests run, and known non-blocking follow-ups.
