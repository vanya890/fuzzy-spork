#!/usr/bin/env node
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const DEFAULT_TITLE = "Fuzzy Spork: Starfall";
const DEFAULT_ATTEMPTS = 5;
const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_RETRY_DELAY_MS = 1_000;
const DEFAULT_MAX_RETRY_DELAY_MS = 4_000;

function validateOptions({ attempts, timeoutMs, retryDelayMs, maxRetryDelayMs }) {
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 10) {
    throw new RangeError("attempts must be an integer from 1 to 10");
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30_000) {
    throw new RangeError("timeoutMs must be an integer from 100 to 30000");
  }
  if (!Number.isInteger(retryDelayMs) || retryDelayMs < 0 || retryDelayMs > 10_000) {
    throw new RangeError("retryDelayMs must be an integer from 0 to 10000");
  }
  if (!Number.isInteger(maxRetryDelayMs) || maxRetryDelayMs < retryDelayMs || maxRetryDelayMs > 30_000) {
    throw new RangeError("maxRetryDelayMs must be between retryDelayMs and 30000");
  }
}

function parsePageUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError("Pages URL is required");
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError("Pages URL must be an absolute HTTPS URL");
  }

  if (url.protocol !== "https:" || url.username || url.password) {
    throw new TypeError("Pages URL must use HTTPS and must not contain credentials");
  }

  url.hash = "";
  return url;
}

function isRetryableStatus(status) {
  return status === 404 || status === 408 || status === 425 || status === 429 || status >= 500;
}

function retryDelay(attempt, baseDelayMs, maxDelayMs) {
  return Math.min(maxDelayMs, baseDelayMs * (2 ** (attempt - 1)));
}

function extractAssets(html, pageUrl) {
  const attributes = /\b(?:src|href)\s*=\s*(["'])(.*?)\1/gi;
  const assets = new Map();

  for (const match of html.matchAll(attributes)) {
    const reference = match[2].trim();
    if (!/\.(?:js|css)(?:[?#]|$)/i.test(reference)) continue;

    let assetUrl;
    try {
      assetUrl = new URL(reference, pageUrl);
    } catch {
      continue;
    }

    if (assetUrl.protocol !== "https:" || assetUrl.origin !== pageUrl.origin) continue;

    const type = /\.css$/i.test(assetUrl.pathname) ? "stylesheet" : "javascript";
    assets.set(assetUrl.href, { url: assetUrl.href, type });
  }

  return [...assets.values()];
}

async function readVerifiedText(url, expectedContentType, options) {
  let lastError;

  for (let attempt = 1; attempt <= options.attempts; attempt += 1) {
    let response;
    try {
      response = await options.fetchImpl(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(options.timeoutMs),
      });
    } catch (error) {
      lastError = error;
      if (attempt === options.attempts) break;
      await options.sleep(retryDelay(attempt, options.retryDelayMs, options.maxRetryDelayMs));
      continue;
    }

    if (response.status !== 200) {
      const error = new Error("HTTP " + response.status + " for " + url);
      if (!isRetryableStatus(response.status)) throw error;
      lastError = error;
      if (attempt === options.attempts) break;
      await options.sleep(retryDelay(attempt, options.retryDelayMs, options.maxRetryDelayMs));
      continue;
    }

    const finalUrl = response.url ? new URL(response.url) : new URL(url);
    if (finalUrl.origin !== new URL(url).origin) {
      throw new Error("request redirected outside the Pages origin: " + finalUrl.origin);
    }

    const contentType = response.headers?.get?.("content-type")?.toLowerCase() || "";
    if (contentType && !contentType.includes(expectedContentType)) {
      throw new Error(
        "unexpected content type for " + url + ": " + contentType
        + " (expected " + expectedContentType + ")",
      );
    }

    let body;
    try {
      body = await response.text();
    } catch (error) {
      lastError = error;
      if (attempt === options.attempts) break;
      await options.sleep(retryDelay(attempt, options.retryDelayMs, options.maxRetryDelayMs));
      continue;
    }

    if (!body.trim()) {
      lastError = new Error("empty response body for " + url);
      if (attempt === options.attempts) break;
      await options.sleep(retryDelay(attempt, options.retryDelayMs, options.maxRetryDelayMs));
      continue;
    }

    return { body, attempts: attempt };
  }

  throw new Error(
    "request failed after " + options.attempts + " attempts for " + url + ": "
    + (lastError?.message || "unknown request error"),
    { cause: lastError },
  );
}

/**
 * Verify a deployed GitHub Pages site and every local JavaScript/CSS asset it references.
 *
 * Retries are bounded and apply to network errors, response-body stream failures, empty bodies, 404s, 408, 425, 429 and 5xx responses.
 * Each request also has a finite timeout. External assets are intentionally skipped.
 */
export async function smokePagesDeployment(inputUrl, {
  fetchImpl = globalThis.fetch,
  attempts = DEFAULT_ATTEMPTS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  maxRetryDelayMs = DEFAULT_MAX_RETRY_DELAY_MS,
  expectedTitle = DEFAULT_TITLE,
  sleep = (milliseconds) => new Promise((resolveSleep) => setTimeout(resolveSleep, milliseconds)),
} = {}) {
  validateOptions({ attempts, timeoutMs, retryDelayMs, maxRetryDelayMs });
  if (typeof fetchImpl !== "function") {
    throw new TypeError("fetch implementation is unavailable");
  }

  const pageUrl = parsePageUrl(inputUrl);
  const requestOptions = {
    fetchImpl,
    attempts,
    timeoutMs,
    retryDelayMs,
    maxRetryDelayMs,
    sleep,
  };

  const page = await readVerifiedText(pageUrl.href, "text/html", requestOptions);
  const titleMatch = page.body.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
  const title = titleMatch?.[1]?.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

  if (title !== expectedTitle) {
    throw new Error("unexpected page title: " + (title || "(missing)") + "; expected " + expectedTitle);
  }

  const assets = extractAssets(page.body, pageUrl);
  const javascriptAssets = assets.filter((asset) => asset.type === "javascript");
  const stylesheetAssets = assets.filter((asset) => asset.type === "stylesheet");

  if (javascriptAssets.length === 0 || stylesheetAssets.length === 0) {
    throw new Error("deployed HTML must reference at least one local JavaScript and one local CSS asset");
  }

  const verifiedAssets = [];
  for (const asset of assets) {
    const expectedContentType = asset.type === "stylesheet" ? "text/css" : "javascript";
    const result = await readVerifiedText(asset.url, expectedContentType, requestOptions);
    verifiedAssets.push({
      ...asset,
      attempts: result.attempts,
      bytes: Buffer.byteLength(result.body, "utf8"),
    });
  }

  return {
    url: pageUrl.href,
    title,
    pageAttempts: page.attempts,
    assets: verifiedAssets,
  };
}

async function main() {
  const inputUrl = process.argv[2] || process.env.PAGES_URL;
  const result = await smokePagesDeployment(inputUrl);
  console.log("GitHub Pages deployment smoke passed: " + result.url);
  console.log("Title: " + result.title);
  console.log("Verified " + result.assets.length + " local assets:");
  for (const asset of result.assets) {
    console.log("- " + asset.type + " " + asset.url + " (" + asset.bytes + " bytes)");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error("Pages deployment smoke failed: " + error.message);
    process.exitCode = 1;
  });
}
