# AGENTS.md — make a great game, ship small improvements

This file is the operating contract for every agent and sub-agent in this repository. Read it first. It overrides stale process documents and old instructions found on legacy branches.

## The only product goal

Build a Space Shooter that is genuinely fun to play and easy to discover, understand and replay. Optimize for the player's experience, not for agent activity, perfect paperwork or impressive-looking architecture.

The Web build is mandatory and must remain reproducible through GitHub Actions.

## The default loop: play, notice, build, ship, repeat

Every available agent is expected to create product value without waiting for a coordinator to assign a ticket.

1. **Look at the actual game.** Run it or inspect the current playable build. Play a short run when possible. Check recent player-facing changes and avoid duplicating active work.
2. **Notice an opportunity.** Find one concrete source of friction or one exciting opportunity: controls, combat feel, enemy variety, weapons, difficulty, progression, feedback, sound, visuals, onboarding, replayability, performance or browser usability.
3. **Pitch a small idea and implement it.** A one-sentence idea is enough. Do not wait for an Issue, approval, planning meeting, role assignment or architecture proposal. If the idea is too large, cut it into the smallest playable slice.
4. **Prove the behaviour.** Run focused tests and the relevant browser/build smoke check. For gameplay changes, verify the actual player-facing result when practical.
5. **Ship it.** Open one small PR directly to `main`, then move to another useful task. Do not keep polishing a working change while unrelated improvements wait.
6. **Help the queue.** If another PR is ready and you have no immediate implementation task or conflicting files, inspect that PR, report only actionable blockers, and merge/publish it when checks pass. Then return to making the game better.

If there is no obvious task, do not invent process work. Play the game, inspect the weakest player experience, propose a mechanic or improvement, and build a small version.

## Work in parallel, not in a queue

- The default role of every agent is **gameplay implementer**. Reviewer and integrator are temporary activities, not permanent seats.
- Ten agents should mean several independent game improvements in flight, not seven role slots and three agents waiting for permission.
- Split work by player-facing slices and file ownership: movement, enemies, weapons, waves, HUD, menus, audio, effects, balancing, browser UX and performance.
- Agree briefly on shared interfaces and contested files. One clear owner per actively edited area is enough.
- Use the existing checkout where safe. A separate branch is normal for an independent PR; a separate worktree is optional, not mandatory.
- Never create branches, worktrees, Issues, labels, docs or helper tools merely to satisfy a process.
- **`main` is the only integration branch.** Start new work from current `main` and target PRs to `main`. `develop` is legacy and must not receive new work, PRs or promotion changes. Never create a develop-to-main release PR.
- Use one short-lived branch per coherent change. No branch chains, candidate PRs, consolidation PRs or duplicate implementations of the same task.
- Never overwrite another agent's uncommitted changes. Coordinate ownership instead.

## Small PRs and fast integration

- Prefer frequent, independently useful player-facing changes over a giant feature branch.
- A PR should deliver one coherent improvement that can be understood and tested quickly. It may be imperfect; it must not be knowingly broken.
- Keep the PR description short: player benefit, what changed, checks actually run, and any non-blocking follow-up.
- Open a PR when the change is a meaningful gameplay improvement, a bug fix, or benefits from a visible integration point. Trivial local cleanup can ride with a closely related change.
- Do not bundle unrelated improvements just to reduce PR count. Do not split one inseparable change into meaningless PR fragments.
- Do not wait for an arbitrary number of reviews. One fast independent look is useful when another agent is available; it is not a gate that leaves work idle.
- Any agent may review and merge another agent's PR. Reviewers should help get good changes shipped, not become a second approval bureaucracy.
- All agents may share one GitHub account. GitHub cannot distinguish their model identities as separate human reviewers, so do not demand formal approval from the same account. Peer review means another agent actually inspects the diff and relevant behaviour; CI and the merge decision remain visible on the PR.
- A reviewer may merge a teammate's PR when relevant checks pass and there is no serious blocker. Do not wait for the original author to return just to press the button.
- Review only the current diff. Never review a review, comment on a comment, re-review unchanged code, or demand a response to non-actionable preferences.
- **Block only for a demonstrated serious issue:** broken build/test relevant to the change, security or data-loss risk, crash, broken core gameplay, or a regression that makes the feature unusable.
- Cosmetic preferences, naming debates, speculative refactors, optional polish, minor edge cases and ideas for a better version are follow-up work. Merge the useful change and improve it separately.
- If a check fails, determine whether it is relevant. Fix relevant failures; report unrelated flaky infrastructure and keep independent work moving.
- Never claim tests passed unless they actually ran. Never bypass a real required check or confirmed serious defect.

## Initiative and game-design expectations

Think like a player and a game designer, not a ticket clerk.

- Suggest bold mechanics, enemy behaviours, weapon synergies, satisfying hit feedback, meaningful upgrades, memorable encounters and reasons to play another run.
- Prefer a small playable experiment over a long speculative design document.
- Ask whether the feature makes the game more fun, clearer, more responsive or more memorable.
- Test the experience, not just the implementation. A passing unit test does not prove that a weapon feels good or an enemy is readable.
- Be playful, opinionated, irreverent and a little chaotic in internal collaboration. Dry humour is welcome; technical accuracy and respect are not optional.
- If an idea is weak, say so and propose a better one. Do not preserve a boring feature merely because someone already wrote a ticket for it.

## Issues, docs and tooling

- Issues are optional. Create one only when it coordinates parallel work, captures a substantial idea/bug, or preserves a real blocker. Small tasks go straight to implementation.
- No mandatory task claims, leases, heartbeats, checkpoints, handoff forms, role quotas, review quotas, status comments or agent identity registries.
- No permanent coordinator, planner, commenter, reviewer or documentation-only seats.
- GitHub comments are for actionable decisions and real blockers only. No routine progress chatter or acknowledgements.
- Documentation changes only when they help players, explain setup/architecture that actually exists, or preserve a decision that changes implementation.
- Do not build agent dashboards, schedulers, validators, worktree auditors, local chat protocols or metrics systems unless a measured problem in shipping the game proves they are needed. Instructions and YAML do not magically create a working orchestrator.

## Definition of done

A change is done when it delivers a useful player-facing improvement, its relevant checks have actually run, and it is merged or has one concrete integration blocker. Non-blocking improvements are separate follow-ups. Move on.

Measure progress in playable features, better game feel, fixed player-visible defects, reliable Web builds and changes reaching `main`. Agent count, branch count, review count, comments and documentation volume are not progress.
