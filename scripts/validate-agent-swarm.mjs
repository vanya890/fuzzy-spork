import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import { parseAllDocuments } from "yaml";

const schemaPath = new URL("../schemas/agent-swarm.schema.json", import.meta.url);
const schema = JSON.parse(await readFile(schemaPath, "utf8"));
const ajv = new Ajv2020({ allErrors: true, strict: true });
const validateSchema = ajv.compile(schema);

function formatAjvErrors(errors = []) {
  return errors.map((error) => {
    const location = error.instancePath || "/";
    const detail = error.keyword === "additionalProperties"
      ? `${error.message}: ${error.params.additionalProperty}`
      : error.keyword === "required"
        ? `${error.message}: ${error.params.missingProperty}`
        : error.message;
    return `${location}: ${detail}`;
  });
}

function validateCrossFieldInvariants(config) {
  const errors = [];
  const coordination = config.coordination;
  const leases = coordination.leases;

  if (leases.heartbeat_interval_seconds >= leases.lease_ttl_seconds) {
    errors.push("/coordination/leases/heartbeat_interval_seconds must be lower than lease_ttl_seconds");
  }

  if (coordination.stable_branch === coordination.integration_branch) {
    errors.push("/coordination/integration_branch must differ from stable_branch");
  }

  if (config.merge.target_branch !== coordination.integration_branch) {
    errors.push("/merge/target_branch must equal /coordination/integration_branch");
  }

  if (config.workload.max_open_claims_per_agent !== coordination.max_active_tasks_per_agent) {
    errors.push("/workload/max_open_claims_per_agent must equal /coordination/max_active_tasks_per_agent");
  }

  return errors;
}

export function validateAgentSwarmSource(source) {
  const documents = parseAllDocuments(source, {
    prettyErrors: true,
    uniqueKeys: true
  });

  if (documents.length !== 1) {
    return {
      valid: false,
      errors: [`YAML: expected exactly one document, found ${documents.length}`]
    };
  }

  const [document] = documents;
  if (document.errors.length > 0) {
    return {
      valid: false,
      errors: document.errors.map((error) => `YAML: ${error.message}`)
    };
  }

  let config;
  try {
    // Bound YAML alias expansion to keep untrusted configuration parsing predictable.
    config = document.toJS({ maxAliasCount: 20 });
  } catch (error) {
    return {
      valid: false,
      errors: [`YAML: ${error.message}`]
    };
  }

  if (!validateSchema(config)) {
    return {
      valid: false,
      errors: formatAjvErrors(validateSchema.errors)
    };
  }

  const invariantErrors = validateCrossFieldInvariants(config);
  if (invariantErrors.length > 0) {
    return { valid: false, errors: invariantErrors };
  }

  return { valid: true, errors: [], config };
}

async function runCli() {
  const configPath = resolve(process.argv[2] ?? ".github/agent-swarm.yml");
  let source;

  try {
    source = await readFile(configPath, "utf8");
  } catch (error) {
    console.error(`Cannot read configuration at ${configPath}: ${error.message}`);
    process.exitCode = 2;
    return;
  }

  const result = validateAgentSwarmSource(source);
  if (!result.valid) {
    console.error(`Agent swarm configuration is invalid: ${configPath}`);
    for (const error of result.errors) console.error(`- ${error}`);
    process.exitCode = 1;
    return;
  }

  console.log(`Agent swarm configuration is valid: ${configPath}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runCli();
}
