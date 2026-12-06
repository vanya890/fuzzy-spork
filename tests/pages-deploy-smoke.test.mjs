import assert from "node:assert/strict";
import test from "node:test";

import { smokePagesDeployment } from "../scripts/smoke-pages-deploy.mjs";

const PAGE_URL = "https://example.test/fuzzy-spork/";
const HTML = `<!doctype html>
<html>
  <head>
    <title>Fuzzy Spork: Starfall</title>
    <script type="module" src="/fuzzy-spork/assets/app.js"></script>
    <link rel="stylesheet" href="/fuzzy-spork/assets/app.css">
  </head>
  <body><div id="game-container"></div></body>
</html>`;

function response(status, body, contentType, url = "") {
  return {
    status,
    url,
    headers: { get: (name) => name.toLowerCase() === "content-type" ? contentType : null },
    text: async () => body,
  };
}

function successfulFetch(calls = []) {
  return async (url) => {
    calls.push(url);
    if (url === PAGE_URL) return response(200, HTML, "text/html; charset=utf-8", url);
    if (url.endsWith("/app.js")) return response(200, "console.log('starfall');", "text/javascript", url);
    if (url.endsWith("/app.css")) return response(200, "#game-container { display: block; }", "text/css", url);
    return response(404, "missing", "text/plain", url);
  };
}

test("verifies the deployed page and all local JS/CSS assets", async () => {
  const calls = [];
  const result = await smokePagesDeployment(PAGE_URL, {
    fetchImpl: successfulFetch(calls),
    sleep: async () => {},
  });

  assert.equal(result.title, "Fuzzy Spork: Starfall");
  assert.equal(result.pageAttempts, 1);
  assert.equal(result.assets.length, 2);
  assert.deepEqual(result.assets.map((asset) => asset.type), ["javascript", "stylesheet"]);
  assert.ok(result.assets.every((asset) => asset.bytes > 0));
  assert.equal(calls.length, 3);
});

test("retries a transient page failure and then succeeds", async () => {
  let pageAttempts = 0;
  const delays = [];
  const fetchImpl = async (url) => {
    if (url === PAGE_URL) {
      pageAttempts += 1;
      if (pageAttempts === 1) return response(503, "warming up", "text/plain", url);
    }
    return successfulFetch()(url);
  };

  const result = await smokePagesDeployment(PAGE_URL, {
    fetchImpl,
    retryDelayMs: 25,
    sleep: async (milliseconds) => delays.push(milliseconds),
  });

  assert.equal(result.pageAttempts, 2);
  assert.deepEqual(delays, [25]);
});

test("retries a transient asset failure", async () => {
  let assetAttempts = 0;
  const fetchImpl = async (url) => {
    if (url.endsWith("/app.js")) {
      assetAttempts += 1;
      if (assetAttempts === 1) return response(502, "bad gateway", "text/plain", url);
      return response(200, "console.log('ready');", "text/javascript", url);
    }
    return successfulFetch()(url);
  };

  const result = await smokePagesDeployment(PAGE_URL, {
    fetchImpl,
    retryDelayMs: 0,
    sleep: async () => {},
  });

  assert.equal(assetAttempts, 2);
  assert.equal(result.assets.find((asset) => asset.type === "javascript").attempts, 2);
});

test("retries a transient response-body stream failure", async () => {
  let assetAttempts = 0;
  const fetchImpl = async (url) => {
    if (url.endsWith("/app.js")) {
      assetAttempts += 1;
      if (assetAttempts === 1) {
        return {
          ...response(200, "", "text/javascript", url),
          text: async () => { throw new TypeError("stream reset"); },
        };
      }
      return response(200, "console.log('recovered');", "text/javascript", url);
    }
    return successfulFetch()(url);
  };

  const result = await smokePagesDeployment(PAGE_URL, {
    fetchImpl,
    retryDelayMs: 0,
    sleep: async () => {},
  });

  assert.equal(assetAttempts, 2);
  assert.equal(result.assets.find((asset) => asset.type === "javascript").attempts, 2);
});

test("retries a transient empty 200 response body", async () => {
  let assetAttempts = 0;
  const fetchImpl = async (url) => {
    if (url.endsWith("/app.css")) {
      assetAttempts += 1;
      if (assetAttempts === 1) return response(200, "", "text/css", url);
      return response(200, "#game-container { display: block; }", "text/css", url);
    }
    return successfulFetch()(url);
  };

  const result = await smokePagesDeployment(PAGE_URL, {
    fetchImpl,
    retryDelayMs: 0,
    sleep: async () => {},
  });

  assert.equal(assetAttempts, 2);
  assert.equal(result.assets.find((asset) => asset.type === "stylesheet").attempts, 2);
});

test("does not retry a permanent authorization failure", async () => {
  let attempts = 0;
  await assert.rejects(
    smokePagesDeployment(PAGE_URL, {
      fetchImpl: async (url) => {
        attempts += 1;
        return response(403, "forbidden", "text/plain", url);
      },
      sleep: async () => {},
    }),
    /HTTP 403/,
  );
  assert.equal(attempts, 1);
});

test("rejects invalid and insecure URLs before making a request", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return response(200, HTML, "text/html");
  };

  await assert.rejects(
    smokePagesDeployment("not-a-url", { fetchImpl }),
    /absolute HTTPS URL/,
  );
  await assert.rejects(
    smokePagesDeployment("http://example.test/", { fetchImpl }),
    /must use HTTPS/,
  );
  assert.equal(calls, 0);
});

test("fails when the deployed page does not reference both local asset types", async () => {
  await assert.rejects(
    smokePagesDeployment(PAGE_URL, {
      fetchImpl: async (url) => response(
        200,
        "<title>Fuzzy Spork: Starfall</title><script src='/fuzzy-spork/assets/app.js'></script>",
        "text/html",
        url,
      ),
      sleep: async () => {},
    }),
    /at least one local JavaScript and one local CSS asset/,
  );
});

test("fails after the bounded retry budget is exhausted", async () => {
  let calls = 0;
  const delays = [];
  await assert.rejects(
    smokePagesDeployment(PAGE_URL, {
      attempts: 3,
      retryDelayMs: 10,
      maxRetryDelayMs: 20,
      fetchImpl: async (url) => {
        calls += 1;
        return response(503, "still unavailable", "text/plain", url);
      },
      sleep: async (milliseconds) => delays.push(milliseconds),
    }),
    /failed after 3 attempts/,
  );
  assert.equal(calls, 3);
  assert.deepEqual(delays, [10, 20]);
});

test("ignores external assets and rejects cross-origin redirects", async () => {
  const htmlWithExternal = HTML.replace(
    "</head>",
    "<script src='https://cdn.example.test/vendor.js'></script></head>",
  );
  const calls = [];
  const result = await smokePagesDeployment(PAGE_URL, {
    fetchImpl: async (url) => {
      calls.push(url);
      if (url === PAGE_URL) return response(200, htmlWithExternal, "text/html", url);
      return successfulFetch()(url);
    },
    sleep: async () => {},
  });
  assert.equal(result.assets.length, 2);
  assert.ok(!calls.some((url) => url.includes("cdn.example.test")));

  await assert.rejects(
    smokePagesDeployment(PAGE_URL, {
      fetchImpl: async (url) => response(
        200,
        HTML,
        "text/html",
        "https://outside.example.test/redirected",
      ),
      sleep: async () => {},
    }),
    /redirected outside the Pages origin/,
  );
});
