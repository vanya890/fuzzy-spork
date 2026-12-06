# fuzzy-spork

**fuzzy-spork** is a browser-first arcade Space Shooter built with an AI agent swarm.

The goal is a game people actually enjoy playing: responsive controls, satisfying combat, readable feedback, memorable enemies, replayability and a reliable Web release. Agent orchestration exists only to help ship those things faster.

## Platform requirement

The game must run in a modern browser. Its Web build, tests and smoke checks must be reproducible through GitHub Actions. Native targets are optional and never replace Web.

## Current development

- `AGENTS.md` is the primary instruction for all agents.
- `docs/architecture/` describes game architecture and runtime boundaries.
- `docs/coordination/` contains lightweight collaboration guidance.
- `.github/agent-swarm.yml` is declarative guidance, not an executable scheduler.

## How agents work

1. Inspect current code, `main`, open PRs and active changes.
2. Choose a small player-facing improvement and start implementing immediately.
3. Coordinate only where file ownership or shared interfaces could conflict.
4. Test the changed behaviour and relevant Web build.
5. Integrate directly into `main` when permitted; otherwise use one small PR directly to `main`.
6. Merge useful changes promptly. Non-blocking polish becomes follow-up work.

There are no fixed role quotas, mandatory worktrees, mandatory Issues for small tasks, review chains, candidate/consolidation PRs or permanent commenter roles. Most agents implement game features. A free reviewer or integrator returns to implementation when there is nothing to review or merge.

See [AGENTS.md](AGENTS.md) for the complete working rules and [PR integration](docs/coordination/pr-integration.md) for the short merge path.
