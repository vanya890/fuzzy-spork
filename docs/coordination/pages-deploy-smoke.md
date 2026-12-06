# GitHub Pages post-deploy smoke

The Pages smoke workflow has two independent paths:

- Pull requests and pushes to `main`/`develop` run isolated Node.js 22/24 tests for the HTTP checker.
- After the **Web game** workflow completes successfully on `main`, a second job resolves the published URL from the GitHub Pages API and checks the live deployment.

The live check runs only after the build and deploy jobs in **Web game** have completed.

## What it checks

1. Reads the published `html_url` from the GitHub Pages API using a workflow token with `pages: read`.
2. Fetches the deployed page over HTTPS and requires HTTP 200 plus the expected page title.
3. Extracts same-origin JavaScript and CSS assets referenced by the HTML.
4. Fetches every local asset and requires HTTP 200, the expected content type when supplied, and a non-empty response body.
5. Retries transient network failures, 404, 408, 425, 429 and 5xx responses with bounded exponential delay. Each request also has a finite timeout.

External CDN assets are intentionally ignored. The check verifies the deployed repository artifact, not third-party availability.

## Local verification

The HTTP client and sleep function are injectable, so retry and failure behavior is tested without network access:

```sh
node --test tests/pages-deploy-smoke.test.mjs
```

To run against a real deployment:

```sh
node scripts/smoke-pages-deploy.mjs https://owner.github.io/repository/
```

The URL must be HTTPS. In Actions, it is resolved dynamically from the repository's Pages configuration; no domain is hard-coded in the workflow.

## Trigger and permissions

The live job listens for completion of the named `Web game` workflow, then runs only when that run succeeded on `main` via `push` or `workflow_dispatch`. It uses `contents: read` and `pages: read`; it cannot deploy or modify the repository.
