# fuzzy-spork

A browser-first arcade Space Shooter. The goal is a game people enjoy playing: responsive controls, satisfying combat, memorable enemies, meaningful progression and reasons to replay.

**The game is the product. Agent coordination exists only to help ship it faster.**

## Platform

The game must run in a modern browser. Web builds, tests and smoke checks must be reproducible through GitHub Actions. Native targets are optional and never replace Web.

## Development

- Read [AGENTS.md](AGENTS.md). It is the only required agent instruction.
- Start from `main`, find a small player-facing improvement, implement it and test it.
- Open small, independent PRs directly to `main`; merge promptly when relevant checks pass and no serious blocker exists.
- Any available agent can implement, review or merge another agent's PR. No fixed role quotas or approval chains.
- `develop` is deprecated. Do not use it for new work.

See [PR integration](docs/coordination/pr-integration.md) for the short shipping path.
