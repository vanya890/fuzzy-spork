#!/usr/bin/env node
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  lstat,
  mkdir,
  open,
  readdir,
  readFile,
  realpath,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MESSAGE_KINDS = new Set(["question", "answer", "decision", "blocker", "handoff", "review"]);
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const MESSAGE_FILENAME = /^\d{8}T\d{9}Z_[A-Za-z0-9][A-Za-z0-9._-]{0,63}_[a-f0-9]{6}\.md$/;
const FRONTMATTER_KEYS = new Set(["thread", "from", "to", "issue", "kind", "created_at"]);

function fail(message) {
  throw new Error(message);
}

function parseOptions(args) {
  const options = Object.create(null);
  for (let index = 0; index < args.length; index += 1) {
    const key = args[index];
    if (!key.startsWith("--") || key.length < 3) fail("Unexpected argument: " + key);
    const name = key.slice(2);
    if (Object.hasOwn(options, name)) fail("Option --" + name + " was provided more than once.");
    const value = args[index + 1];
    if (value === undefined || value.startsWith("--")) fail("Option --" + name + " requires a value.");
    options[name] = value;
    index += 1;
  }
  return options;
}

function validateIdentifier(value, label) {
  if (typeof value !== "string" || !IDENTIFIER.test(value)) {
    fail(label + " must contain 1-64 letters, digits, dots, underscores or hyphens; it must start with a letter or digit.");
  }
  return value;
}

function runGit(args, cwd) {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    timeout: 10_000,
  });
  if (result.error || result.status !== 0) {
    const detail = result.error?.message || result.stderr?.trim() || "exit code " + result.status;
    fail("Cannot resolve the shared repository root: " + detail);
  }
  return result.stdout.trim();
}

export function resolveCommsRoot({ cwd = process.cwd(), env = process.env, git = runGit } = {}) {
  if (env.AGENT_COMMS_DIR?.trim()) return path.resolve(cwd, env.AGENT_COMMS_DIR.trim());

  let commonDir;
  try {
    commonDir = git(["rev-parse", "--path-format=absolute", "--git-common-dir"], cwd);
  } catch {
    commonDir = git(["rev-parse", "--git-common-dir"], cwd);
  }
  if (!commonDir) fail("Git returned an empty common directory.");
  return path.join(path.dirname(path.resolve(cwd, commonDir)), ".agent-comms");
}

async function assertRealDirectory(directory, label) {
  let metadata;
  try {
    metadata = await lstat(directory);
  } catch (error) {
    fail(label + " is unavailable: " + error.message);
  }
  if (metadata.isSymbolicLink() || !metadata.isDirectory()) {
    fail(label + " must be a real directory, not a symlink or file.");
  }
  return realpath(directory);
}

function isWithin(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative));
}

async function getThreadDirectory(root, thread, { create = false } = {}) {
  validateIdentifier(thread, "thread");
  if (create) await mkdir(root, { recursive: true });

  const realRoot = await assertRealDirectory(root, "Communication root");
  const messagesDirectory = path.join(realRoot, "messages");
  if (create) await mkdir(messagesDirectory, { recursive: true });
  const realMessages = await assertRealDirectory(messagesDirectory, "Messages directory");

  const threadDirectory = path.join(realMessages, thread);
  if (create) {
    try {
      await mkdir(threadDirectory);
    } catch (error) {
      if (error.code !== "EEXIST") fail("Cannot create thread directory: " + error.message);
    }
  }

  const realThread = await assertRealDirectory(threadDirectory, "Thread directory");
  if (!isWithin(realMessages, realThread)) fail("Thread directory resolves outside the messages directory.");
  return realThread;
}

function formatTimestamp(date) {
  return date.toISOString().replace(/[-:.]/g, "");
}

function parseFrontmatter(source) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  if (lines[0] !== "---") fail("Message has no YAML frontmatter opening delimiter.");
  const closing = lines.indexOf("---", 1);
  if (closing < 0) fail("Message has no YAML frontmatter closing delimiter.");

  const values = Object.create(null);
  for (const line of lines.slice(1, closing)) {
    const match = line.match(/^([a-z_]+): (.*)$/);
    if (!match) fail("Malformed YAML frontmatter line: " + line);
    const key = match[1];
    const value = match[2];
    if (!FRONTMATTER_KEYS.has(key)) fail("Unknown YAML frontmatter key: " + key);
    if (Object.hasOwn(values, key)) fail("Duplicate YAML frontmatter key: " + key);
    values[key] = value;
  }

  for (const key of FRONTMATTER_KEYS) {
    if (!Object.hasOwn(values, key)) fail("Missing YAML frontmatter key: " + key);
  }

  validateIdentifier(values.thread, "frontmatter thread");
  validateIdentifier(values.from, "frontmatter from");
  validateIdentifier(values.to, "frontmatter to");
  const issueNumber = values.issue === "null" ? null : Number(values.issue);
  if (issueNumber !== null && (!Number.isSafeInteger(issueNumber) || issueNumber < 1)) {
    fail("Frontmatter issue must be a positive safe integer or null.");
  }
  if (!MESSAGE_KINDS.has(values.kind)) fail("Unsupported frontmatter kind: " + values.kind);
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(values.created_at)
    || !Number.isFinite(Date.parse(values.created_at))
  ) {
    fail("Frontmatter created_at must be a UTC ISO-8601 timestamp.");
  }

  return {
    metadata: {
      thread: values.thread,
      from: values.from,
      to: values.to,
      issue: issueNumber,
      kind: values.kind,
      created_at: values.created_at,
    },
    body: lines.slice(closing + 1).join("\n").replace(/^\n/, "").replace(/\n$/, ""),
  };
}

export async function sendMessage({
  root,
  thread,
  from,
  to,
  issue,
  kind,
  body,
  now = new Date(),
  idFactory = () => randomBytes(3).toString("hex"),
}) {
  validateIdentifier(thread, "thread");
  validateIdentifier(from, "from");
  validateIdentifier(to, "to");
  if (issue !== null && (!Number.isSafeInteger(issue) || issue < 1)) fail("issue must be a positive safe integer or null.");
  if (!MESSAGE_KINDS.has(kind)) fail("kind must be one of: " + [...MESSAGE_KINDS].join(", ") + ".");
  if (typeof body !== "string" || !body.trim()) fail("Message body must not be empty.");

  const directory = await getThreadDirectory(root, thread, { create: true });
  const timestamp = formatTimestamp(now);
  const frontmatter = [
    "---",
    "thread: " + thread,
    "from: " + from,
    "to: " + to,
    "issue: " + (issue ?? "null"),
    "kind: " + kind,
    "created_at: " + now.toISOString(),
    "---",
    "",
  ].join("\n");
  const contents = frontmatter + body.replace(/\r\n/g, "\n").replace(/\n*$/, "") + "\n";

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const filename = timestamp + "_" + from + "_" + idFactory() + ".md";
    if (!MESSAGE_FILENAME.test(filename)) fail("The message ID generator returned an invalid identifier.");
    const destination = path.join(directory, filename);
    let handle;
    try {
      handle = await open(destination, "wx", 0o600);
      await handle.writeFile(contents, "utf8");
      await handle.sync();
      await handle.close();
      return {
        filename,
        path: destination,
        metadata: { thread, from, to, issue, kind, created_at: now.toISOString() },
      };
    } catch (error) {
      await handle?.close().catch(() => {});
      if (error.code === "EEXIST") continue;
      fail("Cannot write message: " + error.message);
    }
  }
  fail("Could not allocate a unique message filename after 5 attempts.");
}

export async function listMessages({ root, thread }) {
  const directory = await getThreadDirectory(root, thread);
  const entries = await readdir(directory, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && MESSAGE_FILENAME.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}

export async function readMessage({ root, thread, name }) {
  validateIdentifier(thread, "thread");
  if (typeof name !== "string" || !MESSAGE_FILENAME.test(name)) {
    fail("name must be a message filename returned by the list command.");
  }
  const directory = await getThreadDirectory(root, thread);
  const target = path.join(directory, name);
  let metadata;
  try {
    metadata = await lstat(target);
  } catch (error) {
    fail("Message is unavailable: " + error.message);
  }
  if (metadata.isSymbolicLink() || !metadata.isFile()) fail("Message must be a regular file, not a symlink.");
  const realTarget = await realpath(target);
  if (!isWithin(directory, realTarget)) fail("Message resolves outside the thread directory.");

  const parsed = parseFrontmatter(await readFile(realTarget, "utf8"));
  if (parsed.metadata.thread !== thread) fail("Message frontmatter thread does not match the requested thread.");
  return parsed;
}

function help() {
  return [
    "Local agent communication CLI",
    "",
    "Usage:",
    "  node scripts/coordination/agent-comms.mjs send --thread ID --from AGENT --to RECIPIENT --issue NUMBER|none --kind KIND (--body TEXT | --body-file PATH)",
    "  node scripts/coordination/agent-comms.mjs list --thread ID",
    "  node scripts/coordination/agent-comms.mjs read --thread ID --name FILENAME",
    "",
    "Kinds: " + [...MESSAGE_KINDS].join(", "),
    "Set AGENT_COMMS_DIR to override the shared .agent-comms directory.",
    "",
  ].join("\n");
}

async function main(args) {
  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    process.stdout.write(help());
    return;
  }

  const command = args[0];
  const options = parseOptions(args.slice(1));
  const root = resolveCommsRoot();

  if (command === "send") {
    const allowed = new Set(["thread", "from", "to", "issue", "kind", "body", "body-file"]);
    for (const key of Object.keys(options)) if (!allowed.has(key)) fail("Unknown send option: --" + key);
    if (Boolean(options.body) === Boolean(options["body-file"])) fail("Provide exactly one of --body or --body-file.");
    if (!options.thread || !options.from || !options.to || !options.issue || !options.kind) {
      fail("send requires --thread, --from, --to, --issue and --kind.");
    }
    const issue = options.issue === "none" ? null : Number(options.issue);
    const body = options.body ?? await readFile(options["body-file"], "utf8");
    const result = await sendMessage({
      root,
      thread: options.thread,
      from: options.from,
      to: options.to,
      issue,
      kind: options.kind,
      body,
    });
    process.stdout.write("Message created: messages/" + options.thread + "/" + result.filename + "\n");
    return;
  }

  if (command === "list") {
    for (const key of Object.keys(options)) if (key !== "thread") fail("Unknown list option: --" + key);
    if (!options.thread) fail("list requires --thread.");
    const names = await listMessages({ root, thread: options.thread });
    process.stdout.write(names.length ? names.join("\n") + "\n" : "No messages in this thread.\n");
    return;
  }

  if (command === "read") {
    for (const key of Object.keys(options)) if (!["thread", "name"].includes(key)) fail("Unknown read option: --" + key);
    if (!options.thread || !options.name) fail("read requires --thread and --name.");
    const result = await readMessage({ root, thread: options.thread, name: options.name });
    process.stdout.write("---\n" + JSON.stringify(result.metadata, null, 2) + "\n---\n\n" + result.body + "\n");
    return;
  }

  fail("Unknown command: " + command + "\n\n" + help());
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write("agent-comms: " + error.message + "\n");
    process.exitCode = 1;
  });
}
