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

## Verification

    npm test
    npm run build
    npm run smoke

The smoke check verifies the generated HTML, JavaScript and CSS assets and confirms the game states are present in the production bundle.

## GitHub Pages

The Web game workflow runs tests and builds the site on pull requests. A push to main additionally uploads the dist/ artifact and deploys it to GitHub Pages.

Before the first deployment, open **Repository Settings → Pages → Build and deployment** and select **GitHub Actions** as the source. The workflow uses the repository path /fuzzy-spork/ as Vite's base URL.

The public URL, if Pages is enabled for this repository, is:

https://vanya890.github.io/fuzzy-spork/

## Prototype boundaries

This is the first playable vertical slice, not the full game. It currently includes keyboard and touch movement, shooting, a single enemy archetype, score, a browser-local best score, escalating waves, three hull points, restart and synthesized sound effects. The best score stays on this browser/device; there is no cloud sync, multiplayer, or final art assets.
