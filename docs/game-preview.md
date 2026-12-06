# Web preview

## Local development

Requirements: Node.js 22 or 24 and npm.

    npm ci
    npm run dev

Open the local URL printed by Vite. Controls:

- Move: WASD or arrow keys; on touch devices, use the left virtual joystick.
- Fire: hold Space; on touch devices, hold the right FIRE button.
- Start/restart: Space or click the game area.
- Sound: M toggles synthesized sound effects.

## Current gameplay

- Scouts zigzag, raiders drift laterally, and tanks move straight down with three hit points. Tanks are introduced from wave 3; non-lethal hits flash so damage is visible.
- Score-based waves advance every 150 points. Regular spawn batches grow from one to two and then three enemies, while the active-enemy cap grows gradually to a hard limit of 18.
- Boss encounters are scheduled every four waves from wave 7. If a score increase crosses a scheduled boss wave, that encounter is still triggered rather than skipped.
- A 1.2-second incoming warning precedes each boss. Regular enemies and player bullets are cleared for the encounter; the boss has a scaling health bar, a horizontal sweep, contact damage and a score reward.
- The best score is stored locally in this browser and appears in the HUD and game-over screen. It is not synced to an account or cloud service.

## Enemy archetypes

| Archetype | HP | Speed | Movement | Visual | Score |
|---|---:|---:|---|---|---:|
| Scout | 1 | Fast (1.5x, capped) | Zigzag weave | Orange-tinted | 75 |
| Raider | 1 | Standard (1x) | Lateral drift | Default | 100 |
| Tank | 3 | Slow (0.6x) | Straight down | Green-tinted, larger | 300 |

Tanks only appear starting at wave 3. Early waves (1-2) feature scouts and raiders only.

## Verification

    npm test
    npm run build
    npm run smoke

The smoke check verifies the generated HTML, JavaScript and CSS assets and confirms the game states are present in the production bundle. Boss schedule, health, reward and spawn-pressure rules have focused Node tests independent of Phaser rendering.

## GitHub Pages

The Web game workflow runs tests and builds the site on pull requests. A push to main additionally uploads the dist/ artifact and deploys it to GitHub Pages.

Before the first deployment, open **Repository Settings → Pages → Build and deployment** and select **GitHub Actions** as the source. The workflow uses the repository path /fuzzy-spork/ as Vite's base URL.

The public URL, if Pages is enabled for this repository, is:

https://vanya890.github.io/fuzzy-spork/

## Prototype boundaries

This is an evolving playable vertical slice, not the full game. It currently includes keyboard and touch movement, shooting, three enemy archetypes, bounded wave progression, scheduled boss encounters, score, browser-local best score, three hull points, restart and synthesized sound effects. The best score stays on this browser/device; there is no cloud sync, multiplayer, or final art assets.
