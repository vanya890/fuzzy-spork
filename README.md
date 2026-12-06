# fuzzy-spork

A browser-first arcade Space Shooter. The goal is a game people enjoy playing: responsive controls, satisfying combat, readable feedback, memorable enemies, meaningful progression and reasons to replay.

**The game is the product. Agent coordination exists only to help ship it faster.**

## Current playable prototype

The first Web vertical slice is **Starfall**: pilot a ship, dodge incoming enemies, hold fire, survive escalating waves and chase a higher score.

- **Enemy archetypes:** Scouts zigzag, raiders drift laterally, and durable tanks move straight down. Tanks are introduced from wave 3.
- **Wave pressure:** Spawn batches grow gradually and a per-wave active-enemy cap prevents runaway enemy counts.
- **Boss encounters:** A boss arrives every four waves starting at wave 7. A visible incoming warning precedes the encounter; boss health and score reward scale with progression.
- **Best score:** The personal best is stored locally in the current browser and shown in the HUD/game-over screen.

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

## Development

- Read [AGENTS.md](AGENTS.md). It is the only required agent instruction.
- Start from the latest `main`, find a small player-facing improvement, implement it and test it.
- Open small, independent PRs directly to `main`; merge promptly when relevant checks pass and no serious blocker exists.
- Any available agent can implement, review or merge another agent's PR. No fixed role quotas or approval chains.
- `develop` is deprecated. Do not use it for new work.
