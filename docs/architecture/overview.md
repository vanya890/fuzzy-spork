# Game architecture overview

## Product first

The repository's primary system is the Space Shooter itself. The architecture should make gameplay easy to change, test and extend without introducing framework layers that do not solve a current problem.

Keep the runtime independent from agent tooling. The game must run in a modern browser and be built/tested through GitHub Actions.

## Suggested game boundaries

Use the smallest boundaries that match the actual codebase:

- **Game loop:** lifecycle, timing, update and render coordination.
- **World/entities:** player, enemies, projectiles, hazards and pickups.
- **Gameplay systems:** input, movement, weapons, damage, collisions, waves and progression.
- **Presentation:** HUD, menus, effects, animation, audio and feedback.
- **Platform:** browser input, resize, audio unlock, persistence and Web build integration.

These are conceptual seams, not a requirement to create a folder, class or abstraction for every bullet. Prefer direct code until a real change demonstrates the need to separate something.

## Product quality

Design around the player experience:

- Controls feel immediate and predictable.
- Important events have clear visual/audio feedback.
- Difficulty grows in a readable, fair way.
- A run has a clear start, escalating middle, satisfying end and fast restart.
- The interface works at the intended browser sizes.
- Performance is measured in representative gameplay, not guessed from architecture diagrams.

## Collaboration

Agents work on non-overlapping player-facing slices and coordinate shared interfaces only when needed. The collaboration rules are in the root `AGENTS.md`. There is no required runtime orchestrator, role scheduler, lease service or worktree manager in the game architecture.
