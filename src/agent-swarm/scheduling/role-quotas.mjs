/**
 * Calculate balanced primary-role seats for one scheduling cycle.
 *
 * fairnessDebt stores integer numerators in units of 1 / roles.length.
 * Each cycle adds the current remainder to every role; each selected role
 * spends roles.length units. This keeps the accumulated debt exact.
 */
export function calculateRoleQuotas({
  activeAgentCount,
  roles,
  fairnessDebt = {},
  fairnessRoleOrder,
  tieBreakStart = 0,
}) {
  if (!Number.isSafeInteger(activeAgentCount) || activeAgentCount < 0) {
    throw new TypeError("activeAgentCount must be a non-negative safe integer");
  }

  if (!Array.isArray(roles) || roles.length === 0) {
    throw new TypeError("roles must be a non-empty array");
  }

  for (let index = 0; index < roles.length; index += 1) {
    if (!Object.hasOwn(roles, index)) {
      throw new TypeError("roles must be a dense array without holes");
    }
    if (typeof roles[index] !== "string" || roles[index].trim() === "") {
      throw new TypeError("every role must be a non-empty string");
    }
  }

  if (new Set(roles).size !== roles.length) {
    throw new TypeError("roles must be unique");
  }

  const roleCount = roles.length;
  if (fairnessDebt === null || typeof fairnessDebt !== "object" || Array.isArray(fairnessDebt)) {
    throw new TypeError("fairnessDebt must be an object keyed by role");
  }

  if (fairnessRoleOrder === undefined) {
    if (Object.keys(fairnessDebt).length > 0) {
      throw new TypeError("fairnessRoleOrder is required when reusing persisted fairnessDebt");
    }
    fairnessRoleOrder = roles;
  }

  if (
    !Array.isArray(fairnessRoleOrder)
    || fairnessRoleOrder.length !== roleCount
  ) {
    throw new TypeError("fairnessRoleOrder must match the current ordered roles list");
  }

  for (let index = 0; index < fairnessRoleOrder.length; index += 1) {
    if (
      !Object.hasOwn(fairnessRoleOrder, index)
      || fairnessRoleOrder[index] !== roles[index]
    ) {
      throw new TypeError("fairnessRoleOrder must be a dense array matching the current ordered roles list");
    }
  }

  if (!Number.isSafeInteger(tieBreakStart) || tieBreakStart < 0 || tieBreakStart >= roleCount) {
    throw new RangeError("tieBreakStart must be an integer index within roles");
  }

  const persistedDebtRoles = Object.keys(fairnessDebt);
  const unknownDebtRoles = persistedDebtRoles.filter((role) => !roles.includes(role));
  if (unknownDebtRoles.length > 0) {
    throw new TypeError(`fairnessDebt contains unknown roles: ${unknownDebtRoles.join(", ")}`);
  }

  if (
    persistedDebtRoles.length > 0
    && roles.some((role) => !Object.hasOwn(fairnessDebt, role))
  ) {
    throw new TypeError("persisted fairnessDebt must contain an entry for every role");
  }

  const baseQuota = Math.floor(activeAgentCount / roleCount);
  const remainder = activeAgentCount % roleCount;
  const accruedDebt = new Map();

  for (const role of roles) {
    const previousDebt = Object.hasOwn(fairnessDebt, role) ? fairnessDebt[role] : 0;
    if (!Number.isSafeInteger(previousDebt)) {
      throw new TypeError(`fairnessDebt[${role}] must be a safe integer`);
    }

    const nextDebt = previousDebt + remainder;
    if (!Number.isSafeInteger(nextDebt)) {
      throw new RangeError(`fairness debt overflow for role ${role}`);
    }
    accruedDebt.set(role, nextDebt);
  }

  const tieRank = new Map(
    roles.map((role, index) => [role, (index - tieBreakStart + roleCount) % roleCount]),
  );

  const selectedRoles = [...roles]
    .sort((left, right) => {
      const leftDebt = accruedDebt.get(left);
      const rightDebt = accruedDebt.get(right);
      if (leftDebt !== rightDebt) return leftDebt > rightDebt ? -1 : 1;
      return tieRank.get(left) - tieRank.get(right);
    })
    .slice(0, remainder);

  const selected = new Set(selectedRoles);
  const quotaEntries = [];
  const debtEntries = [];

  for (const role of roles) {
    const debt = accruedDebt.get(role) - (selected.has(role) ? roleCount : 0);
    if (!Number.isSafeInteger(debt)) {
      throw new RangeError(`fairness debt overflow for role ${role}`);
    }

    quotaEntries.push([role, baseQuota + (selected.has(role) ? 1 : 0)]);
    debtEntries.push([role, debt]);
  }

  return {
    baseQuota,
    remainder,
    quotas: Object.fromEntries(quotaEntries),
    fairnessDebt: Object.fromEntries(debtEntries),
    fairnessRoleOrder: [...roles],
    nextTieBreakStart: activeAgentCount === 0
      ? tieBreakStart
      : (tieBreakStart + 1) % roleCount,
    requiresRoleCombination: activeAgentCount > 0 && activeAgentCount < roleCount,
  };
}
