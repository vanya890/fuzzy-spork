import test from "node:test";
import assert from "node:assert/strict";

import { calculateRoleQuotas } from "../src/agent-swarm/scheduling/role-quotas.mjs";

const roles = [
  "coordinator",
  "planner",
  "implementer",
  "reviewer",
  "verifier",
  "commenter",
  "integrator",
];

test("zero agents produces zero seats and does not advance rotation", () => {
  const result = calculateRoleQuotas({ activeAgentCount: 0, roles, tieBreakStart: 3 });

  assert.equal(result.baseQuota, 0);
  assert.equal(result.remainder, 0);
  assert.deepEqual(result.quotas, Object.fromEntries(roles.map((role) => [role, 0])));
  assert.equal(result.nextTieBreakStart, 3);
  assert.equal(result.requiresRoleCombination, false);
});

test("even division gives every role the same quota", () => {
  const result = calculateRoleQuotas({ activeAgentCount: 14, roles });

  assert.deepEqual(result.quotas, Object.fromEntries(roles.map((role) => [role, 2])));
  assert.equal(result.remainder, 0);
  assert.equal(Object.values(result.quotas).reduce((sum, quota) => sum + quota, 0), 14);
});

test("remainder seats rotate across cycles without floating-point debt", () => {
  let fairnessDebt = {};
  let fairnessRoleOrder = roles;
  let tieBreakStart = 0;
  const extraSeats = Object.fromEntries(roles.map((role) => [role, 0]));

  for (let cycle = 0; cycle < roles.length; cycle += 1) {
    const result = calculateRoleQuotas({
      activeAgentCount: 10,
      roles,
      fairnessDebt,
      fairnessRoleOrder,
      tieBreakStart,
    });

    assert.equal(Object.values(result.quotas).reduce((sum, quota) => sum + quota, 0), 10);
    assert.equal(Math.max(...Object.values(result.quotas)) - Math.min(...Object.values(result.quotas)), 1);

    for (const role of roles) {
      if (result.quotas[role] === 2) extraSeats[role] += 1;
    }

    fairnessDebt = result.fairnessDebt;
    fairnessRoleOrder = result.fairnessRoleOrder;
    tieBreakStart = result.nextTieBreakStart;
  }

  assert.deepEqual(Object.values(extraSeats), Array(roles.length).fill(3));
});

test("changing remainder preserves fairness over a repeated schedule", () => {
  let fairnessDebt = {};
  let fairnessRoleOrder = roles;
  let tieBreakStart = 0;
  const extraSeats = Object.fromEntries(roles.map((role) => [role, 0]));
  const agentCounts = [8, 10, 12, 9, 13, 11, 8, 10, 12, 9, 13, 11];

  for (const activeAgentCount of agentCounts) {
    const result = calculateRoleQuotas({
      activeAgentCount,
      roles,
      fairnessDebt,
      fairnessRoleOrder,
      tieBreakStart,
    });

    assert.equal(Object.values(result.quotas).reduce((sum, quota) => sum + quota, 0), activeAgentCount);
    for (const role of roles) {
      extraSeats[role] += result.quotas[role] - result.baseQuota;
    }

    fairnessDebt = result.fairnessDebt;
    fairnessRoleOrder = result.fairnessRoleOrder;
    tieBreakStart = result.nextTieBreakStart;
  }

  const allocations = Object.values(extraSeats);
  assert.ok(Math.max(...allocations) - Math.min(...allocations) <= 1);
});

test("fewer agents than roles marks secondary role composition as required", () => {
  const result = calculateRoleQuotas({ activeAgentCount: 2, roles });

  assert.equal(result.requiresRoleCombination, true);
  assert.equal(Object.values(result.quotas).reduce((sum, quota) => sum + quota, 0), 2);
  assert.equal(Object.values(result.quotas).filter((quota) => quota === 1).length, 2);
});

test("prototype-like role names remain ordinary enumerable quota keys", () => {
  const specialRoles = ["__proto__", "reviewer"];
  const result = calculateRoleQuotas({ activeAgentCount: 3, roles: specialRoles });

  assert.deepEqual(Object.keys(result.quotas), specialRoles);
  assert.equal(Object.hasOwn(result.quotas, "__proto__"), true);
  assert.equal(Object.values(result.quotas).reduce((sum, quota) => sum + quota, 0), 3);
  assert.deepEqual(Object.keys(result.fairnessDebt), specialRoles);
});

test("identical inputs are deterministic and missing debt starts at zero", () => {
  const input = { activeAgentCount: 10, roles, tieBreakStart: 4 };
  assert.deepEqual(calculateRoleQuotas(input), calculateRoleQuotas(input));
  assert.deepEqual(
    calculateRoleQuotas(input).fairnessDebt,
    calculateRoleQuotas({ ...input, fairnessDebt: Object.fromEntries(roles.map((role) => [role, 0])), fairnessRoleOrder: roles }).fairnessDebt,
  );
});

test("rejects malformed inputs and unknown persisted role keys", () => {
  assert.throws(() => calculateRoleQuotas({ activeAgentCount: -1, roles }), /activeAgentCount/);
  assert.throws(() => calculateRoleQuotas({ activeAgentCount: 1.5, roles }), /activeAgentCount/);
  assert.throws(() => calculateRoleQuotas({ activeAgentCount: 1, roles: [] }), /roles/);
  assert.throws(() => calculateRoleQuotas({ activeAgentCount: 1, roles: new Array(1) }), /dense array/);
  const sparseRoleOrder = [...roles];
  delete sparseRoleOrder[2];
  assert.throws(
    () => calculateRoleQuotas({ activeAgentCount: 1, roles, fairnessRoleOrder: sparseRoleOrder }),
    /dense array/,
  );
  assert.throws(() => calculateRoleQuotas({ activeAgentCount: 1, roles: ["reviewer", "reviewer"] }), /unique/);
  assert.throws(() => calculateRoleQuotas({ activeAgentCount: 1, roles, tieBreakStart: 7 }), /tieBreakStart/);
  assert.throws(() => calculateRoleQuotas({ activeAgentCount: 1, roles, fairnessDebt: { unknown: 0 }, fairnessRoleOrder: roles }), /unknown roles/);
  assert.throws(() => calculateRoleQuotas({ activeAgentCount: 1, roles, fairnessDebt: Object.fromEntries(roles.map((role) => [role, role === "reviewer" ? 0.5 : 0])), fairnessRoleOrder: roles }), /safe integer/);
  assert.throws(() => calculateRoleQuotas({ activeAgentCount: 1, roles, fairnessDebt: { reviewer: 0 } }), /fairnessRoleOrder is required/);
  assert.throws(
    () => calculateRoleQuotas({
      activeAgentCount: 1,
      roles,
      fairnessDebt: { reviewer: 3 },
      fairnessRoleOrder: roles,
    }),
    /every role/,
  );
  assert.throws(
    () => calculateRoleQuotas({ activeAgentCount: 1, roles, fairnessRoleOrder: [...roles].reverse() }),
    /fairnessRoleOrder/,
  );
});
