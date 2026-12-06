import test from "node:test";
import assert from "node:assert/strict";
import {
  ARCHETYPES,
  ARCHETYPE_NAMES,
  applyEnemyDamage,
  enemyHorizontalPosition,
  getArchetype,
  selectArchetype
} from "../src/game/enemy-archetypes.js";

test("exports exactly three immutable archetype profiles", () => {
  assert.deepEqual(ARCHETYPE_NAMES, ["scout", "raider", "tank"]);
  assert.equal(ARCHETYPES.length, 3);
  assert.ok(Object.isFrozen(ARCHETYPES));
  for (const archetype of ARCHETYPES) assert.ok(Object.isFrozen(archetype));
});

test("scout is fast, fragile, small and worth fewer points", () => {
  const scout = getArchetype("scout");
  assert.equal(scout.health, 1);
  assert.ok(scout.speedMultiplier > 1);
  assert.equal(scout.movementPattern, "zigzag");
  assert.ok(scout.radius < getArchetype("raider").radius);
  assert.equal(scout.score, 75);
});

test("raider preserves baseline one-hit durability and drift movement", () => {
  const raider = getArchetype("raider");
  assert.equal(raider.health, 1);
  assert.equal(raider.speedMultiplier, 1);
  assert.equal(raider.movementPattern, "drift");
  assert.equal(raider.score, 100);
});

test("tank is slow, durable, large and worth more points", () => {
  const tank = getArchetype("tank");
  assert.equal(tank.health, 3);
  assert.ok(tank.speedMultiplier < 1);
  assert.equal(tank.movementPattern, "straight");
  assert.ok(tank.radius > getArchetype("raider").radius);
  assert.equal(tank.score, 300);
});

test("tanks are gated until wave 3 and weighted selection is deterministic", () => {
  assert.equal(selectArchetype(1, () => 0), "scout");
  assert.equal(selectArchetype(1, () => 0.999), "raider");
  assert.equal(selectArchetype(2, () => 0.999), "raider");
  assert.equal(selectArchetype(3, () => 0.81), "tank");
  assert.equal(selectArchetype(3, () => 0.79), "raider");

  const first = selectArchetype(5, () => 0.35);
  for (let index = 0; index < 100; index += 1) {
    assert.equal(selectArchetype(5, () => 0.35), first);
  }
});

test("scout weave is deterministic and stays within horizontal bounds", () => {
  const center = enemyHorizontalPosition("scout", 100, 100, 0, 0, 0, 0, 18, 942);
  const right = enemyHorizontalPosition("scout", 100, 100, 0, Math.PI / 6.4, 0, 0, 18, 942);
  const left = enemyHorizontalPosition("scout", 100, 100, 0, (3 * Math.PI) / 6.4, 0, 0, 18, 942);
  const clamped = enemyHorizontalPosition("scout", 930, 930, 0, Math.PI / 6.4, 0, 0, 18, 942);

  assert.equal(center, 100);
  assert.equal(right, 155);
  assert.equal(left, 45);
  assert.equal(clamped, 942);
});

test("raider drifts and clamps while tank stays on its spawn column", () => {
  assert.equal(enemyHorizontalPosition("raider", 100, 100, 40, 0, 0.5, 0, 18, 942), 120);
  assert.equal(enemyHorizontalPosition("raider", 930, 930, 40, 0, 1, 0, 18, 942), 942);
  assert.equal(enemyHorizontalPosition("tank", 500, 500, 42, 2, 1, 0, 18, 942), 500);
});

test("multi-hit tank awards its score only when the final hit destroys it", () => {
  const tank = getArchetype("tank");
  let health = tank.health;
  let score = 0;

  for (let hit = 0; hit < 2; hit += 1) {
    const result = applyEnemyDamage(health);
    health = result.health;
    if (result.destroyed) score += tank.score;
    assert.equal(result.destroyed, false);
    assert.equal(score, 0);
  }

  const finalHit = applyEnemyDamage(health);
  health = finalHit.health;
  if (finalHit.destroyed) score += tank.score;

  assert.equal(health, 0);
  assert.equal(finalHit.destroyed, true);
  assert.equal(score, 300);
  assert.deepEqual(applyEnemyDamage(0), { health: 0, destroyed: true });
});
