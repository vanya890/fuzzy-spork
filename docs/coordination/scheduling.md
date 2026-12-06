# Scheduling: maximize playable progress

## Priority

1. P0: a working browser game and reliable GitHub Pages deployment.
2. P1: core gameplay, controls, combat, feedback, progression, restart and replayability.
3. P2: fun, balance, performance, accessibility, responsive layout, visual/audio polish.
4. P3: tools that directly shorten the build/test/ship loop.
5. P4: agent infrastructure and process documentation.

Never displace available P0/P1 game work with P3/P4 process work unless that process change directly unblocks the game.

## Assign work

- Default every free agent to implementation.
- Choose tasks by player impact, skill fit and non-overlapping file ownership.
- Prefer small end-to-end slices over broad frameworks or speculative architecture.
- Create an Issue only when it helps coordinate parallel work or preserve a substantial task/blocker. An Issue is not a prerequisite for starting.
- If a task is blocked, switch to another useful game task instead of waiting.
- Agree on shared interfaces once; do not build a coordination system around ordinary code ownership.

## Parallelism

Split work into independent player-facing slices such as player movement, enemy behaviour, weapons, waves, HUD, audio/feedback, menus, balancing and Web delivery. Keep one clear owner per contested file/interface. Integrate completed slices continuously.

## Measure progress

Count working gameplay improvements, fixed player-visible defects, successful builds and deployed previews. Do not count agents started, branches, worktrees, Issues, PR comments, reviews, documents or planning sessions as progress.
