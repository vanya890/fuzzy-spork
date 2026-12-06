import test from "node:test";
import assert from "node:assert/strict";
import {
  clamp,
  circlesOverlap,
  waveForScore,
  enemySpeedForWave,
  spawnIntervalForWave
} from "../src/game/rules.js";

test("clamp keeps values inside inclusive bounds", () => {
  assert.equal(clamp(-4, 0, 10), 0);
  assert.equal(clamp(14, 0, 10), 10);
  assert.equal(clamp(4, 0, 10), 4);
});

test("circle collision includes tangency and excludes separated circles", () => {
  assert.equal(circlesOverlap(0, 0, 5, 10, 0, 5), true);
  assert.equal(circlesOverlap(0, 0, 5, 10.01, 0, 5), false);
  assert.equal(circlesOverlap(0, 0, 2, 0, 0, 1), true);
});

test("score advances one wave per 150 points", () => {
  assert.equal(waveForScore(0), 1);
  assert.equal(waveForScore(149), 1);
  assert.equal(waveForScore(150), 2);
  assert.equal(waveForScore(450), 4);
});

test("enemy speed increases with wave and remains capped", () => {
  assert.ok(enemySpeedForWave(2) > enemySpeedForWave(1));
  assert.equal(enemySpeedForWave(100), 230);
});

test("spawn interval decreases with wave and remains playable", () => {
  assert.ok(spawnIntervalForWave(2) < spawnIntervalForWave(1));
  assert.equal(spawnIntervalForWave(100), 320);
});
