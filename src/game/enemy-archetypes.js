/**
 * Pure enemy archetype data and deterministic gameplay helpers for Starfall.
 * No Phaser dependency and no per-frame object allocation.
 */

const ARCHETYPE_BY_NAME = Object.freeze({
  scout: Object.freeze({
    name: "scout",
    health: 1,
    speedMultiplier: 1.5,
    movementPattern: "zigzag",
    radius: 12,
    score: 75,
    tint: 0xffaa33,
    weight: 4
  }),
  raider: Object.freeze({
    name: "raider",
    health: 1,
    speedMultiplier: 1,
    movementPattern: "drift",
    radius: 14,
    score: 100,
    tint: 0xffffff,
    weight: 4
  }),
  tank: Object.freeze({
    name: "tank",
    health: 3,
    speedMultiplier: 0.6,
    movementPattern: "straight",
    radius: 22,
    score: 300,
    tint: 0x88ff88,
    weight: 2
  })
});

export const ARCHETYPE_NAMES = Object.freeze(Object.keys(ARCHETYPE_BY_NAME));
export const ARCHETYPES = Object.freeze(ARCHETYPE_NAMES.map((name) => ARCHETYPE_BY_NAME[name]));

const EARLY_ARCHETYPES = Object.freeze([ARCHETYPE_BY_NAME.scout, ARCHETYPE_BY_NAME.raider]);
const EARLY_TOTAL_WEIGHT = EARLY_ARCHETYPES.reduce((sum, archetype) => sum + archetype.weight, 0);
const ALL_TOTAL_WEIGHT = ARCHETYPES.reduce((sum, archetype) => sum + archetype.weight, 0);

/**
 * Return the immutable profile for a known archetype.
 *
 * @param {string} name
 * @returns {object | undefined}
 */
export function getArchetype(name) {
  return ARCHETYPE_BY_NAME[name];
}

/**
 * Select an archetype using an injected RNG returning a value in [0, 1).
 * Tanks are excluded until wave 3. Pools and weights are precomputed.
 *
 * @param {number} wave
 * @param {() => number} random
 * @returns {string}
 */
export function selectArchetype(wave, random = Math.random) {
  const pool = wave < 3 ? EARLY_ARCHETYPES : ARCHETYPES;
  const totalWeight = wave < 3 ? EARLY_TOTAL_WEIGHT : ALL_TOTAL_WEIGHT;
  const value = random();
  const roll = Number.isFinite(value)
    ? Math.min(1 - Number.EPSILON, Math.max(0, value))
    : 0;
  let threshold = roll * totalWeight;

  for (const archetype of pool) {
    if (threshold < archetype.weight) return archetype.name;
    threshold -= archetype.weight;
  }

  return pool[pool.length - 1].name;
}

/**
 * Calculate horizontal position for an enemy without mutating its state.
 *
 * @param {string} archetype
 * @param {number} spawnX
 * @param {number} currentX
 * @param {number} drift
 * @param {number} elapsedSeconds
 * @param {number} deltaSeconds
 * @param {number} [phase=0]
 * @param {number} minX
 * @param {number} maxX
 * @returns {number}
 */
export function enemyHorizontalPosition(
  archetype,
  spawnX,
  currentX,
  drift,
  elapsedSeconds,
  deltaSeconds,
  phase = 0,
  minX,
  maxX
) {
  let nextX = currentX;

  if (archetype === "scout") {
    nextX = spawnX + Math.sin(elapsedSeconds * 3.2 + phase) * 55;
  } else if (archetype === "raider") {
    nextX = currentX + drift * deltaSeconds;
  }

  return Math.min(maxX, Math.max(minX, nextX));
}

/**
 * Apply one hit and report whether the enemy was destroyed.
 *
 * @param {number} health
 * @param {number} [damage=1]
 * @returns {{health: number, destroyed: boolean}}
 */
export function applyEnemyDamage(health, damage = 1) {
  const remainingHealth = Math.max(0, health - Math.max(0, damage));
  return { health: remainingHealth, destroyed: remainingHealth === 0 };
}
