# Role quota calculator

## Purpose

`src/agent-swarm/scheduling/role-quotas.mjs` implements the pure arithmetic part of the role scheduler described in [scheduling.md](scheduling.md). It calculates primary-role seats for one scheduling cycle. It does not discover agents, claim tasks, assign individuals, or launch runtimes.

## API

```js
import { calculateRoleQuotas } from "../../src/agent-swarm/scheduling/role-quotas.mjs";

const state = calculateRoleQuotas({
  activeAgentCount: 10,
  roles: ["coordinator", "planner", "implementer", "reviewer", "verifier", "commenter", "integrator"],
  fairnessDebt: {}, // use persisted state; omitted means a new zero-history schedule
  fairnessRoleOrder: ["coordinator", "planner", "implementer", "reviewer", "verifier", "commenter", "integrator"],
  tieBreakStart: 0, // persist the returned nextTieBreakStart
});
```

The result contains:

- `baseQuota`: `floor(activeAgentCount / roles.length)`;
- `remainder`: seats that must be distributed above the base quota;
- `quotas`: primary seats per role, summing exactly to the active agent count;
- `fairnessDebt`: updated integer debt to persist for the next cycle;
- `fairnessRoleOrder`: ordered role list used to interpret the debt and tie-break index; reject old state if this list changes;
- `nextTieBreakStart`: next cyclic tie-break position to persist;
- `requiresRoleCombination`: true when fewer agents than roles exist.

## Fairness accounting

For each cycle, the current remainder is added to every role's debt. A role receiving an extra seat spends `roles.length` debt units. Debt therefore uses integer numerators in units of `1 / roles.length`; no floating-point fractions accumulate. Highest debt receives the next extra seat. Equal debts are resolved by the cyclic role order, which advances once per non-empty cycle.

Persist `fairnessDebt`, `fairnessRoleOrder` and `nextTieBreakStart` atomically with the scheduling-cycle record, and pass all three values into the next call. The module requires `fairnessRoleOrder` whenever non-empty persisted debt is reused, and rejects a partial debt map: a persisted snapshot must contain every role exactly once. An empty debt map is the explicit zero-history initialization. The role list and its order must remain stable while reusing debt; if it changes, explicitly reset/migrate the history instead of interpreting old debt under a new denominator. If the history is missing or unknown, initialize all debts to zero and the tie-break index to zero; do not infer historical fairness from comments or GitHub activity.

## Fewer agents than roles

When `0 < activeAgentCount < roles.length`, the result still allocates primary seats and sets `requiresRoleCombination`. The caller must apply a separately specified role-combination matrix from [roles.md](roles.md). With zero active agents, no roles need to be combined and the flag is false. This module intentionally does not invent secondary role assignments or treat an unfilled role as an available agent.

## Validation

Run the focused tests with a current Node.js runtime:

```sh
node --test tests/role-quotas.test.mjs
```
