# fuzzy-spork

**fuzzy-spork** is a browser-first arcade Space Shooter built with an AI agent swarm.

The goal is a game people actually enjoy playing: responsive controls, satisfying combat, readable feedback, memorable enemies, replayability and a reliable Web release. Agent orchestration exists only to help ship those things faster.

## Current playable prototype

The first Web vertical slice is **Starfall**: pilot a ship, dodge incoming enemies, hold fire, survive escalating waves and chase a higher score.

### Run locally

Requirements: Node.js 24 and npm.

```powershell
npm ci
npm run dev
```

Controls: WASD or arrow keys to move, Space to fire/start/restart, M to toggle sound. On touch devices, use the left virtual joystick and hold FIRE on the right.

### Verify the build

```powershell
npm run verify
```

The verification command runs unit tests, a production Vite build and a built-artifact smoke test. GitHub Actions repeats tests on Node.js 22 and 24 and prepares the GitHub Pages Web build.

See [Web preview](docs/game-preview.md) and [ADR-0003: Web-first game stack](docs/decisions/0003-web-first-game-stack.md).

## Platform requirement

The game must run in a modern browser. Its Web build, tests and smoke checks must be reproducible through GitHub Actions. Native targets are optional and never replace Web.

## Agent collaboration

- `AGENTS.md` is the primary instruction for all agents.
- `docs/architecture/` describes game architecture and runtime boundaries.
- `docs/coordination/` contains lightweight collaboration guidance.
- `.github/agent-swarm.yml` is declarative guidance, not an executable scheduler.

See [AGENTS.md](AGENTS.md) for the complete working rules and [PR integration](docs/coordination/pr-integration.md) for the short merge path.
