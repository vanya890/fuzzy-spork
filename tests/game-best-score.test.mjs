import assert from "node:assert/strict";
import test from "node:test";

import { createBestScoreStore } from "../src/game/best-score.js";

const STORAGE_KEY = "fuzzy-spork:starfall:best-score:v1";

function createMemoryStorage(initialValue = null) {
  const values = new Map();
  if (initialValue !== null) values.set(STORAGE_KEY, String(initialValue));

  return {
    values,
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
  };
}

test("starts at zero when no best score has been saved", () => {
  const storage = createMemoryStorage();
  const store = createBestScoreStore({ storageProvider: () => storage });

  assert.equal(store.load(), 0);
});

test("loads a valid non-negative integer best score", () => {
  const storage = createMemoryStorage("12500");
  const store = createBestScoreStore({ storageProvider: () => storage });

  assert.equal(store.load(), 12500);
});

test("ignores malformed, negative, fractional and unsafe stored scores", async (t) => {
  for (const value of ["not-a-score", "-100", "12.5", "Infinity", "9007199254740992"]) {
    await t.test(value, () => {
      const storage = createMemoryStorage(value);
      const store = createBestScoreStore({ storageProvider: () => storage });
      assert.equal(store.load(), 0);
    });
  }
});

test("persists only a new record and never lowers the best score", () => {
  const storage = createMemoryStorage("500");
  const store = createBestScoreStore({ storageProvider: () => storage });

  assert.equal(store.save(400), 500);
  assert.equal(storage.getItem(STORAGE_KEY), "500");
  assert.equal(store.save(900), 900);
  assert.equal(storage.getItem(STORAGE_KEY), "900");
  assert.equal(store.save(900), 900);
  assert.equal(store.save(700), 900);
  assert.equal(storage.getItem(STORAGE_KEY), "900");
});

test("rejects invalid scores without changing the saved record", () => {
  const storage = createMemoryStorage("300");
  const store = createBestScoreStore({ storageProvider: () => storage });

  for (const value of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1, "1000"]) {
    assert.equal(store.save(value), 300);
  }

  assert.equal(storage.getItem(STORAGE_KEY), "300");
});

test("keeps a new record in memory when persistent writes fail", () => {
  const storage = {
    getItem: () => "100",
    setItem: () => {
      throw new Error("storage quota exceeded");
    },
  };
  const store = createBestScoreStore({ storageProvider: () => storage });

  assert.equal(store.save(800), 800);
  assert.equal(store.load(), 800);
});

test("falls back safely when the storage provider or read operation throws", () => {
  const unavailable = createBestScoreStore({
    storageProvider: () => {
      throw new Error("storage access denied");
    },
  });
  assert.equal(unavailable.load(), 0);
  assert.equal(unavailable.save(200), 200);

  const unreadable = createBestScoreStore({
    storageProvider: () => ({
      getItem: () => {
        throw new Error("storage read denied");
      },
      setItem: () => {},
    }),
  });
  assert.equal(unreadable.load(), 0);
  assert.equal(unreadable.save(300), 300);
});

test("works with a read-only storage implementation", () => {
  const store = createBestScoreStore({
    storageProvider: () => ({ getItem: () => "700" }),
  });

  assert.equal(store.load(), 700);
  assert.equal(store.save(900), 900);
});
