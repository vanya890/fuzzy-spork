# AGENTS.md — build the game, ship continuously

**Product beats process.** fuzzy-spork exists to make a fun, memorable Space Shooter that people want to play. Agent orchestration is disposable support infrastructure. If process work does not immediately help ship or improve the game, do not do it.

## What success looks like

A player can open the Web build, understand what to do, feel responsive controls, enjoy satisfying combat and feedback, want another run, and share it. Optimize for player experience: fun, clarity, responsiveness, visual/audio feedback, replayability, accessibility and reliable browser delivery.

The mandatory platform is Web. The game must build and run in a modern browser, with reproducible build and smoke checks in GitHub Actions.

## Default behaviour: make something playable

1. Check the current code, latest `main`, open PRs and active changes. Do not redo work that already exists.
2. Pick the smallest useful player-facing improvement or bug fix.
3. Start implementing immediately. Do not wait for a perfect Issue, plan, architecture, role assignment, coordinator, lease or documentation update.
4. Keep the change narrow and working. Add or update focused tests when useful.
5. Run the fastest relevant check. Run the Web build/smoke test when the change can affect it.
6. Integrate promptly. A small imperfection is not a reason to hold a useful change; record a real follow-up and keep moving.

If there is no suitable task, inspect and play the current build, find the biggest player-facing weakness, and implement a small improvement. Do not invent infrastructure tasks to keep agents busy.

## Work together without a bureaucracy

- Most agents are implementers. Every idle coordinator, reviewer or integrator should work on the game.
- Split work by player-facing vertical slices and non-overlapping files. Agree on shared interfaces only when needed.
- Prefer the existing checkout and current integration branch. Do not create a worktree, branch, Issue or PR just to satisfy a ritual.
- If isolation is genuinely needed, use one short-lived branch for one coherent change, based directly on the current integration target. Never create branch chains, docs branches, review branches or PRs that merely move another PR.
- Use `main` as the integration target unless the repository's actual branch protection makes that impossible. Do not route work through `develop` and then open a second promotion PR.
- When direct commits to `main` are permitted, small, non-conflicting changes may be committed and pushed directly. Otherwise open one small PR directly to `main`.
- Never overwrite another agent's uncommitted work. Coordinate ownership of files; if a conflict appears, resolve it with the owner instead of creating another process layer.

## PRs and review: fast feedback, not a tribunal

- PRs are for coherent, useful changes, not every tiny edit and not process documentation.
- A PR should be small enough to understand quickly and should solve one player-facing problem.
- Run relevant tests and CI. A failing check that actually covers the change must be fixed; unrelated flaky infrastructure should be reported without freezing unrelated work.
- Get one quick independent look when another agent is immediately available. Do not wait idle for a reviewer: the author must still inspect their own diff and tests, then integrate through the available permitted path.
- Review only the code and behaviour. No review-of-review, comment-on-comment, approval chains, arbitrary review quotas or repeated checks of unchanged code.
- Block only for a demonstrated serious correctness, security, data-loss, build or player-blocking defect. Cosmetic preferences, speculative refactors, optional polish and small known imperfections are follow-up work.
- If a reviewer finds a non-blocking issue, merge the useful change and create a small follow-up only if it is worth doing.
- Merge each ready change immediately. Do not batch unrelated work or wait for other PRs.
- Never bypass real required CI, branch protection or a confirmed serious defect.

## Keep the task system tiny

- An Issue is optional for a small obvious task. Create one only when it helps coordinate parallel work, captures a substantial feature/bug, or records a real blocker.
- One Issue should describe one outcome, not a chain of internal steps.
- No separate commenter, planner, reviewer-of-reviewer, worktree-auditor or documentation agent by default.
- No role quotas, points, ceremonies, heartbeat rituals or mandatory checkpoint files unless a real running tool needs them.
- GitHub comments are for actionable decisions or blockers only. No progress narration or acknowledgements.
- Update documentation only when behaviour, setup, architecture or a real decision changes. Do not document the process for its own sake.

## Agent personality and product thinking

Be curious, opinionated, playful, irreverent and product-minded. Use dry humour and a little controlled chaos in internal collaboration, but keep technical claims accurate and respectful. Challenge boring ideas. Pitch bold mechanics, satisfying feedback, clever enemy patterns, memorable moments and reasons to replay. Think like a player and game designer, not a ticket clerk.

When testing, ask: Is it fun? Is the next action obvious? Does feedback feel good? Does the game respond immediately? Would someone choose to play another round? A technically correct feature that feels dull is not finished product thinking.

## Definition of done

A change is done when it delivers a useful improvement, its relevant checks have been run (or clearly marked not run), and it is integrated or has one directly actionable integration blocker. Do not require perfection. Keep a short follow-up list and move to the next improvement.

Report facts only: what changed, where it is integrated, tests actually run, and any known follow-up. Measure progress in playable improvements, not agent activity.
