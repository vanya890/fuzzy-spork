# GitHub Pages post-deploy smoke

The live Pages smoke is a job inside the **Web game** workflow and runs only after the deployment job succeeds. It consumes the exact `page_url` output returned by `actions/deploy-pages`; it does not guess the site domain or make a second GitHub API request.

## What it checks

1. Requires an absolute HTTPS deployment URL without embedded credentials.
2. Fetches the published HTML and requires HTTP 200, `text/html` when a content type is supplied, and the expected title `Fuzzy Spork: Starfall`.
3. Extracts same-origin JavaScript and CSS assets referenced by the HTML.
4. Fetches every local asset and requires HTTP 200, the expected content type when supplied, and a non-empty response body.
5. Rejects redirects outside the Pages origin.
6. Retries transient network failures, response-body stream failures, empty bodies, 404, 408, 425, 429 and 5xx responses with bounded exponential delay. Each request also has a finite timeout.

External CDN assets are intentionally ignored. The check verifies the deployed repository artifact, not third-party availability.

## Verification

The HTTP client and sleep function are injectable, so retry and failure behavior is tested without network access. The existing `npm test` command discovers this suite automatically; run it alone with:

```sh
node --test tests/pages-deploy-smoke.test.mjs
```

To run against a real deployment:

```sh
node scripts/smoke-pages-deploy.mjs https://owner.github.io/repository/
```

The URL must be HTTPS. In Actions, the value comes from `needs.deploy.outputs.page_url`.

## Workflow behavior and permissions

- Pull requests run the deterministic unit tests in the existing Node.js 22/24 matrix. Deployment and live smoke are skipped.
- A push to `main` or manual dispatch on `main` builds and deploys the Pages artifact, then runs the live HTTP smoke.
- The post-deploy job uses only `contents: read`; it cannot deploy or modify the repository.
