#!/usr/bin/env node
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { lstat, mkdir, readdir, writeFile, readFile, realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const MESSAGE_KINDS = new Set(["question", "answer", "decision", "blocker", "handoff", "review"]);
const IDENTIFIER = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/;
const MAX_BODY_BYTES = 32 * 1024;
const MESSAGE_FILENAME = /^\d{8}T\d{6}(?:\d{3})?Z_[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}_[a-f0-9]{8}\.md$/;

function assertIdentifier(value, name) {
  if (typeof value !== "string" || !IDENTIFIER.test(value) || value === "." || value === "..") {
    throw new TypeError(`${name} must be 1-80 safe ASCII letters, digits, dots, underscores or hyphens`);
  }
  return value;
}

export function resolveCommsDirectory({ cwd = process.cwd(), env = process.env } = {}) {
  if (Object.hasOwn(env, "AGENT_COMMS_DIR")) {
    if (typeof env.AGENT_COMMS_DIR !== "string" || !env.AGENT_COMMS_DIR.trim()) {
      throw new Error("AGENT_COMMS_DIR is set but empty");
    }
    return resolve(cwd, env.AGENT_COMMS_DIR);
  }

  let commonDir;
  try {
    commonDir = execFileSync("git", ["rev-parse", "--git-common-dir"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch {
    throw new Error("cannot resolve the shared repository root; run inside a Git worktree or set AGENT_COMMS_DIR");
  }

  if (!commonDir) throw new Error("git returned an empty common directory");
  const absoluteCommonDir = resolve(cwd, commonDir);
  const repositoryRoot = basename(absoluteCommonDir).toLowerCase() === ".git"
    ? dirname(absoluteCommonDir)
    : absoluteCommonDir;
  return join(repositoryRoot, ".agent-comms");
}

function validateMessage(input) {
  const thread = assertIdentifier(input.thread, "thread");
  const from = assertIdentifier(input.from, "from");
  const to = input.to === "all" ? "all" : assertIdentifier(input.to, "to");

  if (!MESSAGE_KINDS.has(input.kind)) {
    throw new TypeError(`kind must be one of: ${[...MESSAGE_KINDS].join(", ")}`);
  }
  if (input.issue !== null && (!Number.isSafeInteger(input.issue) || input.issue < 1)) {
    throw new TypeError("issue must be a positive safe integer or null");
  }
  if (typeof input.body !== "string" || !input.body.trim()) {
    throw new TypeError("body must contain non-whitespace text");
  }
  if (Buffer.byteLength(input.body, "utf8") > MAX_BODY_BYTES) {
    throw new RangeError(`body exceeds ${MAX_BODY_BYTES} bytes`);
  }
  return { thread, from, to, kind: input.kind, issue: input.issue, body: input.body.trim() };
}

async function assertContainedDirectory(root, candidate) {
  const [realRoot, realCandidate] = await Promise.all([realpath(root), realpath(candidate)]);
  const relativePath = relative(realRoot, realCandidate);
  if (relativePath === ".." || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
    throw new Error("communications thread directory resolves outside AGENT_COMMS_DIR");
  }
}

async function ensureRealDirectory(root, candidate, { create = false } = {}) {
  if (create) {
    try {
      await mkdir(candidate);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }

  const metadata = await lstat(candidate);
  if (metadata.isSymbolicLink() || !metadata.isDirectory()) {
    throw new Error("communications path component must be a real directory, not a symlink or file");
  }
  await assertContainedDirectory(root, candidate);
  return candidate;
}

async function ensureThreadDirectory(root, thread, { create = false } = {}) {
  assertIdentifier(thread, "thread");
  if (create) await mkdir(root, { recursive: true });

  const messagesDir = join(root, "messages");
  await ensureRealDirectory(root, messagesDir, { create });
  const threadDir = join(messagesDir, thread);
  await ensureRealDirectory(root, threadDir, { create });
  return threadDir;
}

function parseMessageContent(content) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  if (lines[0] !== "---") throw new Error("message has no YAML frontmatter opening delimiter");
  const closing = lines.indexOf("---", 1);
  if (closing < 0) throw new Error("message has no YAML frontmatter closing delimiter");

  const allowed = new Set(["thread", "from", "to", "issue", "kind", "created_at"]);
  const values = Object.create(null);
  for (const line of lines.slice(1, closing)) {
    const match = line.match(/^([a-z_]+): (.*)$/);
    if (!match) throw new Error("malformed YAML frontmatter line: " + line);
    const key = match[1];
    if (!allowed.has(key)) throw new Error("unknown YAML frontmatter key: " + key);
    if (Object.hasOwn(values, key)) throw new Error("duplicate YAML frontmatter key: " + key);
    values[key] = match[2];
  }

  for (const key of allowed) {
    if (!Object.hasOwn(values, key)) throw new Error("missing YAML frontmatter key: " + key);
  }

  const thread = assertIdentifier(values.thread, "frontmatter thread");
  const from = assertIdentifier(values.from, "frontmatter from");
  const to = values.to === "all" ? "all" : assertIdentifier(values.to, "frontmatter to");
  const issue = values.issue === "null" ? null : Number(values.issue);
  if (issue !== null && (!Number.isSafeInteger(issue) || issue < 1)) {
    throw new Error("frontmatter issue must be a positive safe integer or null");
  }
  if (!MESSAGE_KINDS.has(values.kind)) throw new Error("unsupported frontmatter kind: " + values.kind);
  const parsedDate = new Date(values.created_at);
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(values.created_at)
    || !Number.isFinite(parsedDate.getTime())
    || parsedDate.toISOString() !== values.created_at
  ) {
    throw new Error("frontmatter created_at must be a valid UTC ISO-8601 calendar timestamp");
  }

  return {
    metadata: { thread, from, to, issue, kind: values.kind, created_at: values.created_at },
    body: lines.slice(closing + 1).join("\n").replace(/^\n/, "").replace(/\n$/, ""),
  };
}

export async function sendMessage(input, { commsDir, now = new Date() } = {}) {
  const message = validateMessage(input);
  const root = commsDir ? resolve(commsDir) : resolveCommsDirectory();
  const threadDir = await ensureThreadDirectory(root, message.thread, { create: true });

  await assertContainedDirectory(root, threadDir);

  const createdAt = now.toISOString();
  const timestamp = createdAt.replace(/[-:.]/g, "").replace("000Z", "Z");
  const header = [
    "---",
    `thread: ${message.thread}`,
    `from: ${message.from}`,
    `to: ${message.to}`,
    `issue: ${message.issue ?? "null"}`,
    `kind: ${message.kind}`,
    `created_at: ${createdAt}`,
    "---",
    "",
  ].join("\n");
  const contents = `${header}${message.body}\n`;

  // Exclusive creation prevents concurrent agents from overwriting or appending
  // to another agent's message. A random suffix handles same-millisecond sends.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const shortId = randomBytes(4).toString("hex");
    const filename = `${timestamp}_${message.from}_${shortId}.md`;
    const destination = join(threadDir, filename);
    try {
      await writeFile(destination, contents, { encoding: "utf8", flag: "wx", mode: 0o600 });
      return { path: destination, filename, createdAt, thread: message.thread };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
  throw new Error("could not allocate a unique message filename after 5 attempts");
}

export async function listMessages(thread, { commsDir } = {}) {
  assertIdentifier(thread, "thread");
  const root = commsDir ? resolve(commsDir) : resolveCommsDirectory();
  let threadDir;
  let entries;
  try {
    threadDir = await ensureThreadDirectory(root, thread);
    entries = await readdir(threadDir, { withFileTypes: true });
    await assertContainedDirectory(root, threadDir);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }

  const filenames = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => entry.name)
    .sort();
  const messages = [];
  for (const filename of filenames) {
    messages.push({
      filename,
      content: await readFile(join(threadDir, filename), "utf8"),
    });
  }
  return messages;
}

export async function readMessage(thread, filename, { commsDir } = {}) {
  assertIdentifier(thread, "thread");
  if (typeof filename !== "string" || !MESSAGE_FILENAME.test(filename)) {
    throw new TypeError("name must be a message filename returned by list");
  }

  const root = commsDir ? resolve(commsDir) : resolveCommsDirectory();
  const threadDir = await ensureThreadDirectory(root, thread);
  await assertContainedDirectory(root, threadDir);
  const target = join(threadDir, filename);
  let metadata;
  try {
    metadata = await lstat(target);
  } catch (error) {
    throw new Error("message is unavailable: " + error.message);
  }
  if (metadata.isSymbolicLink() || !metadata.isFile()) {
    throw new Error("message must be a regular file, not a symlink");
  }
  await assertContainedDirectory(root, target);

  const content = await readFile(target, "utf8");
  const parsed = parseMessageContent(content);
  if (parsed.metadata.thread !== thread) {
    throw new Error("message frontmatter thread does not match the requested thread");
  }
  return { filename, content, ...parsed };
}

function parseOptions(args, allowed, booleanFlags = new Set()) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const key = args[index];
    if (!key.startsWith("--") || !allowed.has(key.slice(2))) {
      throw new Error(`unknown option: ${key}`);
    }
    const name = key.slice(2);
    if (Object.hasOwn(options, name)) throw new Error(`duplicate option: ${key}`);
    if (booleanFlags.has(name)) {
      options[name] = true;
      continue;
    }
    const value = args[index + 1];
    if (value === undefined || value.startsWith("--")) throw new Error(`missing value for ${key}`);
    options[name] = value;
    index += 1;
  }
  return options;
}

function help() {
  return [
    "Local agent communication",
    "",
    "Send a message:",
    "  node scripts/coordination/local-comms.mjs send --thread issue-24 --from agent-id --to all --kind question --body-file message.md [--issue 24]",
    "",
    "List a thread:",
    "  node scripts/coordination/local-comms.mjs list --thread issue-24 [--json]",
    "",
    "Read one message:",
    "  node scripts/coordination/local-comms.mjs read --thread issue-24 --name message.md",
    "",
    "Set AGENT_COMMS_DIR to override the default shared <repository>/.agent-comms directory.",
  ].join("\n");
}

export async function main(argv = process.argv.slice(2), env = process.env) {
  const [command, ...rest] = argv;
  if (!command || command === "help" || command === "--help") {
    process.stdout.write(help() + "\n");
    return 0;
  }

  const commsDir = resolveCommsDirectory({ env });
  if (command === "send") {
    const options = parseOptions(rest, new Set(["thread", "from", "to", "kind", "issue", "body", "body-file"]));
    if (options.body !== undefined && options["body-file"] !== undefined) {
      throw new Error("use only one of --body or --body-file");
    }
    if (options.body === undefined && options["body-file"] === undefined) {
      throw new Error("send requires --body or --body-file");
    }
    const body = options.body ?? await readFile(resolve(options["body-file"]), "utf8");
    const result = await sendMessage({
      thread: options.thread,
      from: options.from,
      to: options.to,
      kind: options.kind,
      issue: options.issue === undefined ? null : Number(options.issue),
      body,
    }, { commsDir });
    process.stdout.write(`created ${result.path}\n`);
    return 0;
  }

  if (command === "read") {
    const options = parseOptions(rest, new Set(["thread", "name"]));
    const message = await readMessage(options.thread, options.name, { commsDir });
    process.stdout.write(message.content);
    return 0;
  }

  if (command === "list") {
    const options = parseOptions(rest, new Set(["thread", "json"]), new Set(["json"]));
    const messages = await listMessages(options.thread, { commsDir });
    if (options.json) process.stdout.write(JSON.stringify(messages, null, 2) + "\n");
    else if (messages.length === 0) process.stdout.write(`No messages in thread ${options.thread}.\n`);
    else process.stdout.write(messages.map((message) => message.content).join("\n---\n"));
    return 0;
  }

  throw new Error(`unknown command: ${command}\n\n${help()}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((code) => { process.exitCode = code; }).catch((error) => {
    process.stderr.write(`local-comms: ${error.message}\n`);
    process.exitCode = 2;
  });
}
