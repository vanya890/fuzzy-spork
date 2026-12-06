/**
 * Pure wave-pressure and boss progression rules for Starfall.
 * This module has no Phaser dependency so encounter transitions stay testable.
 */

const FIRST_BOSS_WAVE = 7;
const BOSS_WAVE_INTERVAL = 4;

export const BOSS_TELEGRAPH_MS = 1200;

function normalizeWave(value) {
  return Number.isFinite(value) ? Math.max(1, Math.floor(value)) : 1;
}

export function regularSpawnCount(wave) {
  const currentWave = normalizeWave(wave);
  if (currentWave <= 4) return 1;
  if (currentWave <= 18) return 2;
  return 3;
}

export function maxActiveEnemies(wave) {
  return Math.min(18, 5 + normalizeWave(wave));
}

export function isBossWave(wave) {
  const currentWave = normalizeWave(wave);
  return currentWave >= FIRST_BOSS_WAVE &&
    (currentWave - FIRST_BOSS_WAVE) % BOSS_WAVE_INTERVAL === 0;
}

/**
 * Return the next scheduled boss wave after the last one handled.
 * The scene compares its score-derived wave against this value, so a score
 * jump can never silently skip a boss encounter.
 */
export function nextBossWaveAfter(lastBossWave) {
  const lastWave = Number.isFinite(lastBossWave) ? Math.max(0, Math.floor(lastBossWave)) : 0;
  if (lastWave < FIRST_BOSS_WAVE) return FIRST_BOSS_WAVE;
  return FIRST_BOSS_WAVE +
    (Math.floor((lastWave - FIRST_BOSS_WAVE) / BOSS_WAVE_INTERVAL) + 1) * BOSS_WAVE_INTERVAL;
}

export function bossHpForWave(wave) {
  if (!isBossWave(wave)) return 0;
  const cycles = Math.floor((normalizeWave(wave) - FIRST_BOSS_WAVE) / BOSS_WAVE_INTERVAL);
  return 10 + cycles * 3;
}

export function bossRewardForWave(wave) {
  if (!isBossWave(wave)) return 0;
  const cycles = Math.floor((normalizeWave(wave) - FIRST_BOSS_WAVE) / BOSS_WAVE_INTERVAL);
  return 300 + cycles * 50;
}

export function createBossState(wave) {
  const currentWave = normalizeWave(wave);
  const hp = bossHpForWave(currentWave);
  if (hp === 0) return null;
  return Object.freeze({
    wave: currentWave,
    hp,
    maxHp: hp,
    score: bossRewardForWave(currentWave),
    defeated: false
  });
}

export function applyBossDamage(state, damage = 1) {
  if (!state || state.defeated) return { state, defeated: false };
  const amount = Number.isFinite(damage) ? Math.max(0, Math.floor(damage)) : 0;
  if (amount === 0) return { state, defeated: false };

  const hp = Math.max(0, state.hp - amount);
  const nextState = Object.freeze({
    ...state,
    hp,
    defeated: hp === 0
  });
  return { state: nextState, defeated: nextState.defeated };
}
