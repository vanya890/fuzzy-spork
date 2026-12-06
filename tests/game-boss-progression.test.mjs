import test from "node:test";
import { waveForScore } from "../src/game/rules.js";
import assert from "node:assert/strict";
import {
  BOSS_TELEGRAPH_MS,
  regularSpawnCount,
  maxActiveEnemies,
  isBossWave,
  nextBossWaveAfter,
  bossHpForWave,
  bossRewardForWave,
  createBossState,
  applyBossDamage
} from "../src/game/boss-progression.js";

test("regular spawn batches increase gradually and remain bounded", () => {
  for (let wave = 1; wave <= 4; wave += 1) assert.equal(regularSpawnCount(wave), 1);
  for (let wave = 5; wave <= 18; wave += 1) assert.equal(regularSpawnCount(wave), 2);
  assert.equal(regularSpawnCount(19), 3);
  assert.equal(regularSpawnCount(100), 3);
  assert.equal(regularSpawnCount(0), 1);
  assert.equal(regularSpawnCount(Number.NaN), 1);
});

test("active regular enemy cap increases but never exceeds 18", () => {
  assert.equal(maxActiveEnemies(1), 6);
  assert.equal(maxActiveEnemies(7), 12);
  assert.equal(maxActiveEnemies(13), 18);
  assert.equal(maxActiveEnemies(100), 18);
  for (let wave = 1; wave < 40; wave += 1) {
    assert.ok(maxActiveEnemies(wave + 1) >= maxActiveEnemies(wave));
  }
});

test("boss telegraph has a bounded visible duration", () => {
  assert.equal(BOSS_TELEGRAPH_MS, 1200);
});

test("bosses are scheduled every four waves starting at wave seven", () => {
  for (const wave of [7, 11, 15, 19, 23]) assert.equal(isBossWave(wave), true);
  for (const wave of [1, 2, 6, 8, 9, 10, 12, 14, 16]) {
    assert.equal(isBossWave(wave), false, "wave " + wave);
  }
  assert.equal(isBossWave(Number.NaN), false);
});

test("next boss wave is not skipped when score progression jumps a wave", () => {
  assert.equal(nextBossWaveAfter(0), 7);
  assert.equal(nextBossWaveAfter(6), 7);
  assert.equal(nextBossWaveAfter(7), 11);
  assert.equal(nextBossWaveAfter(8), 11);
  assert.equal(nextBossWaveAfter(11), 15);
  assert.equal(nextBossWaveAfter(19), 23);
});

test("boss health and reward scale only on scheduled boss waves", () => {
  assert.equal(bossHpForWave(6), 0);
  assert.equal(bossHpForWave(7), 10);
  assert.equal(bossHpForWave(11), 13);
  assert.equal(bossHpForWave(15), 16);
  assert.equal(bossHpForWave(19), 19);
  assert.equal(bossRewardForWave(6), 0);
  assert.equal(bossRewardForWave(7), 300);
  assert.equal(bossRewardForWave(11), 350);
  assert.equal(bossRewardForWave(15), 400);
});

test("boss state is immutable and starts at full health with a score reward", () => {
  assert.equal(createBossState(6), null);
  assert.deepEqual(createBossState(7), {
    wave: 7,
    hp: 10,
    maxHp: 10,
    score: 300,
    defeated: false
  });
  assert.ok(Object.isFrozen(createBossState(7)));
});

test("boss damage is immutable, bounded and reports defeat exactly once", () => {
  const initial = createBossState(7);
  const firstHit = applyBossDamage(initial, 3);
  assert.equal(initial.hp, 10);
  assert.equal(firstHit.state.hp, 7);
  assert.equal(firstHit.state.defeated, false);
  assert.equal(firstHit.defeated, false);

  const lethalHit = applyBossDamage(firstHit.state, 99);
  assert.equal(lethalHit.state.hp, 0);
  assert.equal(lethalHit.state.defeated, true);
  assert.equal(lethalHit.defeated, true);

  const repeatedHit = applyBossDamage(lethalHit.state, 1);
  assert.equal(repeatedHit.state, lethalHit.state);
  assert.equal(repeatedHit.defeated, false);
});

test("boss damage ignores non-positive or invalid damage", () => {
  const initial = createBossState(7);
  assert.equal(applyBossDamage(initial, 0).state, initial);
  assert.equal(applyBossDamage(initial, -4).state, initial);
  assert.equal(applyBossDamage(initial, Number.NaN).state, initial);
});

test("boss rewards do not skip the next scheduled boss wave", () => {
  for (const [bossWave, nextWave] of [[7, 11], [11, 15], [15, 19]]) {
    const reward = bossRewardForWave(bossWave);
    const firstScore = (bossWave - 1) * 150;
    const lastScore = bossWave * 150 - 1;
    for (let score = firstScore; score <= lastScore; score += 1) {
      assert.ok(waveForScore(score + reward) < nextWave, "boss wave " + bossWave + " score " + score);
    }
  }
});
