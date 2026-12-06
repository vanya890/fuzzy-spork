const STORAGE_KEY = "fuzzy-spork:starfall:best-score:v1";

function getStorage(storageProvider) {
  try {
    return storageProvider();
  } catch {
    return null;
  }
}

/**
 * Keeps the highest score for this browser origin.
 *
 * Storage failures are non-fatal: the record remains available in memory for
 * the current page session, while a later visit safely starts from zero.
 */
export function createBestScoreStore({
  storageProvider = () => globalThis.localStorage,
} = {}) {
  const storage = getStorage(storageProvider);
  let bestScore = 0;
  let loaded = false;

  function load() {
    if (loaded) return bestScore;
    loaded = true;

    if (!storage || typeof storage.getItem !== "function") return bestScore;

    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (raw === null || raw === undefined || raw === "") return bestScore;

      const parsed = Number(raw);
      if (Number.isSafeInteger(parsed) && parsed >= 0) {
        bestScore = parsed;
      }
    } catch {
      // Storage can be disabled or throw in private browsing contexts.
    }

    return bestScore;
  }

  function save(score) {
    const currentBest = load();
    if (!Number.isSafeInteger(score) || score < 0 || score <= currentBest) {
      return currentBest;
    }

    bestScore = score;

    if (storage && typeof storage.setItem === "function") {
      try {
        storage.setItem(STORAGE_KEY, String(score));
      } catch {
        // Keep the new record in memory even if persistence is unavailable.
      }
    }

    return bestScore;
  }

  return Object.freeze({ load, save });
}
