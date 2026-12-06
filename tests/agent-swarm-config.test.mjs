import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, stringify } from "yaml";
import { validateAgentSwarmSource } from "../scripts/validate-agent-swarm.mjs";

const baselineSource = await readFile(new URL("../.github/agent-swarm.yml", import.meta.url), "utf8");
const baseline = parse(baselineSource);

function validateMutation(mutator) {
  const config = structuredClone(baseline);
  mutator(config);
  return validateAgentSwarmSource(stringify(config));
}

test("accepts the checked-in agent swarm configuration", () => {
  const result = validateAgentSwarmSource(baselineSource);
  assert.equal(result.valid, true, result.errors?.join("\n"));
});

test("rejects a missing required top-level section", () => {
  const result = validateMutation((config) => delete config.observability);
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /observability/);
});

test("rejects an unsupported schema version", () => {
  const result = validateMutation((config) => { config.schema_version = 2; });
  assert.equal(result.valid, false);
});

test("rejects an unknown role", () => {
  const result = validateMutation((config) => { config.distribution.roles[0] = "artist"; });
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /must be equal to one of the allowed values/);
});

test("rejects duplicate roles", () => {
  const result = validateMutation((config) => { config.distribution.roles[1] = config.distribution.roles[0]; });
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /duplicate items/);
});

test("rejects a heartbeat interval that is not shorter than the lease", () => {
  const result = validateMutation((config) => {
    config.coordination.leases.heartbeat_interval_seconds = 900;
  });
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /heartbeat_interval_seconds must be lower/);
});

test("rejects a non-positive stale grace period", () => {
  const result = validateMutation((config) => {
    config.coordination.leases.stale_grace_seconds = 0;
  });
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /must be >= 1/);
});

test("rejects non-boolean policy values", () => {
  const result = validateMutation((config) => {
    config.pull_requests.candidate_prs_enabled = "true";
  });
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /must be boolean/);
});

test("rejects unknown configuration keys", () => {
  const result = validateMutation((config) => {
    config.coordination.unreviewed_setting = true;
  });
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /must NOT have additional properties/);
});

test("rejects duplicate YAML mapping keys", () => {
  const result = validateAgentSwarmSource("schema_version: 1\nschema_version: 1\n");
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /YAML:/);
});

test("rejects malformed YAML", () => {
  const result = validateAgentSwarmSource("schema_version: [1\nproject: {");
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /YAML:/);
});

test("keeps autonomous merge disabled during the bootstrap stage", () => {
  const result = validateMutation((config) => { config.merge.enabled = true; });
  assert.equal(result.valid, false);
});

test("requires the merge target to match the configured integration branch", () => {
  const result = validateMutation((config) => { config.merge.target_branch = "main"; });
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /target_branch must equal/);
});

test("requires one consistent per-agent task limit", () => {
  const result = validateMutation((config) => { config.workload.max_open_claims_per_agent = 2; });
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /max_open_claims_per_agent must equal/);
});

test("defines the same validation gates in push and pull request CI", async () => {
  const workflowSource = await readFile(new URL("../.github/workflows/agent-swarm-config.yml", import.meta.url), "utf8");
  const workflow = parse(workflowSource);
  const requiredPaths = [
    ".github/agent-swarm.yml",
    "schemas/**",
    "scripts/validate-agent-swarm.mjs",
    "tests/**",
    "package-lock.json"
  ];

  assert.deepEqual(workflow.jobs.validate.strategy.matrix["node-version"], [22, 24]);
  assert.equal(workflow.jobs.validate.steps[0].with["persist-credentials"], false);
  assert.ok(workflow.on.push.paths);
  assert.ok(workflow.on.pull_request.paths);
  for (const path of requiredPaths) {
    assert.ok(workflow.on.push.paths.includes(path), `push trigger is missing ${path}`);
    assert.ok(workflow.on.pull_request.paths.includes(path), `pull_request trigger is missing ${path}`);
  }

  const commands = workflow.jobs.validate.steps.map((step) => step.run).filter(Boolean);
  assert.ok(commands.includes("npm ci"));
  assert.ok(commands.includes("npm test"));
  assert.ok(commands.includes("npm run validate:swarm"));
});

test("rejects multi-document YAML", () => {
  const result = validateAgentSwarmSource("schema_version: 1\n---\nschema_version: 1\n");
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /exactly one document/);
});

test("identifies the name of an unknown configuration key", () => {
  const result = validateMutation((config) => {
    config.coordination.unreviewed_setting = true;
  });
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /unreviewed_setting/);
});

test("allows a stale grace period longer than the lease TTL", () => {
  const result = validateMutation((config) => {
    config.coordination.leases.stale_grace_seconds = 1800;
  });
  assert.equal(result.valid, true, result.errors?.join("\n"));
});

test("preserves role combining when fewer agents than roles are active", () => {
  const result = validateMutation((config) => {
    config.distribution.combine_roles_when_agents_below_role_count = false;
  });
  assert.equal(result.valid, false);
});

test("allows disabling reviewer/integrator pairing", () => {
  const result = validateMutation((config) => {
    config.distribution.allow_reviewer_to_integrate_when_pool_is_small = false;
  });
  assert.equal(result.valid, true, result.errors?.join("\n"));
});

test("only allows role rebalancing between tasks", () => {
  const result = validateMutation((config) => {
    config.workload.rebalance_only_between_tasks = false;
  });
  assert.equal(result.valid, false);
});

test("requires a shared epic or dependency for PR batching", () => {
  const result = validateMutation((config) => {
    config.pull_requests.batch_requires_shared_epic_or_dependency = false;
  });
  assert.equal(result.valid, false);
});

test("requires review of the final combined diff", () => {
  const result = validateMutation((config) => {
    config.pull_requests.require_review_of_final_combined_diff = false;
  });
  assert.equal(result.valid, false);
});

test("requires a final PR link when closing superseded candidates", () => {
  const result = validateMutation((config) => {
    config.pull_requests.close_superseded_candidates_with_final_pr_link = false;
  });
  assert.equal(result.valid, false);
});

test("requires at least two active agents before merge can be considered", () => {
  const result = validateMutation((config) => {
    config.distribution.minimum_active_agents_for_merge = 1;
  });
  assert.equal(result.valid, false);
});

test("never allows author and reviewer roles to be merged", () => {
  const result = validateMutation((config) => {
    config.distribution.preserve_author_reviewer_separation = false;
  });
  assert.equal(result.valid, false);
});

test("accepts the minimum positive stale grace period", () => {
  const result = validateMutation((config) => {
    config.coordination.leases.stale_grace_seconds = 1;
  });
  assert.equal(result.valid, true, result.errors?.join("\n"));
});

test("reports the two-agent merge minimum explicitly", () => {
  const result = validateMutation((config) => {
    config.distribution.minimum_active_agents_for_merge = 1;
  });
  assert.equal(result.valid, false);
  assert.match(result.errors.join("\n"), /must be >= 2/);
});

test("CLI returns exit code 2 when the configuration file cannot be read", () => {
  const validatorPath = fileURLToPath(new URL("../scripts/validate-agent-swarm.mjs", import.meta.url));
  const missingConfigPath = join(tmpdir(), "fuzzy-spork-missing-agent-swarm.yml");
  const child = spawnSync(process.execPath, [validatorPath, missingConfigPath], { encoding: "utf8" });

  assert.equal(child.status, 2, child.stderr);
  assert.match(child.stderr, /Cannot read configuration/);
});
