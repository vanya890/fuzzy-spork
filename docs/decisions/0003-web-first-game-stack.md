# ADR-0003: Web-first stack for the first playable game slice

- Status: accepted for the first playable vertical slice
- Date: 2026-12-06
- Scope: first playable Space Shooter prototype and its CI pipeline

## Context

The repository requires a reproducible browser build and automated GitHub Actions validation. The first playable slice is a 2D top-down Space Shooter. The game architecture defers long-term engine commitments, but this ADR selects a concrete stack for the first working minimal prototype and CI path.

The immediate goal is a small, playable browser build, not a general-purpose engine abstraction or a native-first project.

## Decision

Use the following stack for the first vertical slice:

- **Phaser 3.90.0** for 2D rendering, input and the game scene lifecycle.
- **JavaScript ES modules** for gameplay code. TypeScript remains an option if the codebase's type-safety needs justify the extra setup.
- **Vite 8.4.1** for local development and static production bundling.
- **Node.js 22 and 24 in CI**, with Node.js 24 as the local baseline, plus npm and a committed lockfile for reproducible installs.
- **GitHub Actions + GitHub Pages** for CI and browser preview publishing.

The prototype uses Phaser's Canvas/WebGL browser renderers and does not depend on native extensions, server-side runtime services, or external game APIs.

## Rationale

1. Phaser is purpose-built for 2D browser games and supports both Canvas and WebGL rendering.
2. Phaser 3.90.0 is a mature 3.x API line suitable for a low-risk first slice; the decision can be revisited before production-scale systems if the game direction changes.
3. JavaScript ES modules keep the first prototype small and align with the browser runtime. Phaser ships TypeScript definitions, so gradual type adoption remains possible.
4. Vite provides a simple static build and local server without imposing a UI framework.
5. Node 24 is the local baseline; CI verifies both Node 22 and 24. npm lockfile installation makes builds reproducible.
6. GitHub Pages can host the generated static artifact. Its official Actions deployment flow uses a build artifact and a separate deployment job with pages:write and id-token:write permissions.

## Consequences

- The game is 2D and browser-first. A 3D requirement or a native-console target would require revisiting this ADR.
- Gameplay rules that can be tested independently should remain in pure modules rather than depending on Phaser objects.
- The initial slice avoids an asset pipeline and uses generated vector-like shapes, keeping the first build self-contained.
- CI must run unit tests, create the Web bundle, and verify that the expected HTML/JS/CSS assets exist.
- GitHub repository Pages settings must use **GitHub Actions** as the publishing source before the deploy job can publish successfully.
- The ADR does not promise that the current repository already has a configured Pages environment or a live URL.
