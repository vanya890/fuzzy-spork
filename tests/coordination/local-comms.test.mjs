import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  listMessages,
  readMessage,
  resolveCommsDirectory,
  sendMessage,
} from "../../scripts/coordination/local-comms.mjs";

const SCRIPT = fileURLToPath(new URL("../../scripts/coordination/local-comms.mjs", import.meta.url));

async function temporaryDirectory(t) {
  const directory = await mkdtemp(join(tmpdir(), "fuzzy-spork-comms-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

function git(cwd, ...args) {
  execFileSync("git", args, { cwd, stdio: "ignore" });
}

test("resolves one shared communications directory from a linked worktree", async (t) => {
  const root = await temporaryDirectory(t);
  const linked = join(root, "linked");
  await mkdir(root, { recursive: true });
  git(root, "init", "-b", "main");
  git(root, "config", "user.name", "Comms Test");
  git(root, "config", "user.email", "comms@example.invalid");
  await writeFile(join(root, "README.md"), "test\n");
  git(root, "add", "README.md");
  git(root, "commit", "-m", "initial");
  git(root, "worktree", "add", "-b", "agent/test", linked);

  assert.equal(resolveCommsDirectory({ cwd: linked, env: {} }), join(root, ".agent-comms"));
});

test("AGENT_COMMS_DIR overrides Git root resolution", () => {
  const override = resolve("custom", "messages");
  assert.equal(
    resolveCommsDirectory({ cwd: process.cwd(), env: { AGENT_COMMS_DIR: override } }),
    override,
  );
});

test("concurrent sends create separate immutable message files", async (t) => {
  const commsDir = await temporaryDirectory(t);
  const now = new Date("2026-12-06T10:42:00.000Z");
  const base = {
    thread: "issue-24",
    to: "all",
    kind: "question",
    issue: 24,
    body: "Can you review the local communication contract?",
  };

  const sent = await Promise.all([
    sendMessage({ ...base, from: "agent-one" }, { commsDir, now }),
    sendMessage({ ...base, from: "agent-two" }, { commsDir, now }),
  ]);
  assert.equal(new Set(sent.map((item) => item.filename)).size, 2);

  const messages = await listMessages("issue-24", { commsDir });
  assert.equal(messages.length, 2);
  assert.deepEqual(messages.map((item) => item.filename), [...messages.map((item) => item.filename)].sort());
  assert.match(messages[0].content, /^---\nthread: issue-24\n/);
  assert.ok(messages.every((item) => item.content.endsWith("\n")));
});

test("list returns an empty array for a thread that does not exist", async (t) => {
  const commsDir = await temporaryDirectory(t);
  assert.deepEqual(await listMessages("issue-missing", { commsDir }), []);
});

test("rejects a thread directory symlink that escapes the communications root", async (t) => {
  const commsDir = await temporaryDirectory(t);
  const outside = await temporaryDirectory(t);
  const messagesDir = join(commsDir, "messages");
  await mkdir(messagesDir, { recursive: true });
  try {
    await symlink(outside, join(messagesDir, "issue-escape"), process.platform === "win32" ? "junction" : "dir");
  } catch (error) {
    if (["EPERM", "EACCES", "ENOSYS"].includes(error.code)) {
      t.skip(`directory symlinks are unavailable: ${error.code}`);
      return;
    }
    throw error;
  }

  await assert.rejects(listMessages("issue-escape", { commsDir }), /real directory/);
  await assert.rejects(sendMessage({
    thread: "issue-escape",
    from: "agent-one",
    to: "all",
    kind: "question",
    issue: 24,
    body: "must not escape",
  }, { commsDir }), /real directory/);
});

test("rejects path traversal and invalid message metadata", async (t) => {
  const commsDir = await temporaryDirectory(t);
  const valid = {
    thread: "issue-24",
    from: "agent-one",
    to: "all",
    kind: "question",
    issue: 24,
    body: "A useful message.",
  };

  await assert.rejects(sendMessage({ ...valid, thread: "../outside" }, { commsDir }), /thread must be/);
  await assert.rejects(sendMessage({ ...valid, from: "../../agent" }, { commsDir }), /from must be/);
  await assert.rejects(sendMessage({ ...valid, kind: "heartbeat" }, { commsDir }), /kind must be/);
  await assert.rejects(sendMessage({ ...valid, issue: 0 }, { commsDir }), /issue must be/);
  await assert.rejects(sendMessage({ ...valid, body: "   " }, { commsDir }), /body must contain/);
});

test("CLI send and list --json work with an explicit local directory", async (t) => {
  const commsDir = await temporaryDirectory(t);
  const env = { ...process.env, AGENT_COMMS_DIR: commsDir };
  const bodyFile = join(commsDir, "body.md");
  await writeFile(bodyFile, "CLI smoke test message from body file");
  const sent = spawnSync(process.execPath, [
    SCRIPT,
    "send",
    "--thread", "smoke-test",
    "--from", "cli-agent",
    "--to", "all",
    "--kind", "answer",
    "--body-file", bodyFile,
    "--issue", "24",
  ], { encoding: "utf8", env });
  assert.equal(sent.status, 0, sent.stderr);
  assert.match(sent.stdout, /created .*\.md/);

  const listed = spawnSync(process.execPath, [
    SCRIPT, "list", "--thread", "smoke-test", "--json",
  ], { encoding: "utf8", env });
  assert.equal(listed.status, 0, listed.stderr);
  const messages = JSON.parse(listed.stdout);
  assert.equal(messages.length, 1);
  assert.match(messages[0].content, /CLI smoke test message from body file/);

  const read = spawnSync(process.execPath, [
    SCRIPT, "read", "--thread", "smoke-test", "--name", messages[0].filename,
  ], { encoding: "utf8", env });
  assert.equal(read.status, 0, read.stderr);
  assert.match(read.stdout, /CLI smoke test message from body file/);
});

test("CLI rejects unknown commands and path traversal", async (t) => {
  const commsDir = await temporaryDirectory(t);
  const env = { ...process.env, AGENT_COMMS_DIR: commsDir };
  const invalid = spawnSync(process.execPath, [
    SCRIPT, "send", "--thread", "../escape", "--from", "agent", "--to", "all",
    "--kind", "question", "--body", "nope",
  ], { encoding: "utf8", env });
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /thread must be/);
});

test("read retrieves one message by filename and validates its metadata", async (t) => {
  const commsDir = await temporaryDirectory(t);
  const sent = await sendMessage({
    thread: "issue-24",
    from: "agent-reader",
    to: "all",
    kind: "question",
    issue: 24,
    body: "Read this message.\nKeep the second line.",
  }, { commsDir, now: new Date("2026-12-06T10:54:00.000Z") });

  const message = await readMessage("issue-24", sent.filename, { commsDir });
  assert.equal(message.filename, sent.filename);
  assert.deepEqual(message.metadata, {
    thread: "issue-24",
    from: "agent-reader",
    to: "all",
    issue: 24,
    kind: "question",
    created_at: "2026-12-06T10:54:00.000Z",
  });
  assert.equal(message.body, "Read this message.\nKeep the second line.");
});

test("read rejects malformed and duplicate frontmatter", async (t) => {
  const commsDir = await temporaryDirectory(t);
  const sent = await sendMessage({
    thread: "issue-invalid",
    from: "agent-reader",
    to: "all",
    kind: "question",
    issue: null,
    body: "Body",
  }, { commsDir });
  await writeFile(sent.path, "---\nthread: issue-invalid\nthread: overwritten\n---\nBody\n");
  await assert.rejects(
    readMessage("issue-invalid", sent.filename, { commsDir }),
    /duplicate YAML frontmatter key/,
  );
});

test("read rejects a symlink message file", async (t) => {
  const commsDir = await temporaryDirectory(t);
  const sent = await sendMessage({
    thread: "issue-symlink",
    from: "agent-reader",
    to: "all",
    kind: "question",
    issue: null,
    body: "Original",
  }, { commsDir });
  const outside = join(commsDir, "outside.md");
  await writeFile(outside, "---\nthread: issue-symlink\n---\nOutside\n");
  await rm(sent.path);
  try {
    await symlink(outside, sent.path, "file");
  } catch (error) {
    if (["EPERM", "EACCES", "ENOSYS"].includes(error.code)) {
      t.skip("file symlinks are unavailable: " + error.code);
      return;
    }
    throw error;
  }
  await assert.rejects(
    readMessage("issue-symlink", sent.filename, { commsDir }),
    /regular file, not a symlink/,
  );
});

test("send rejects a messages symlink before creating an outside thread directory", async (t) => {
  const commsDir = await temporaryDirectory(t);
  const outside = await temporaryDirectory(t);
  await symlink(outside, join(commsDir, "messages"), "junction");

  await assert.rejects(sendMessage({
    thread: "must-not-escape",
    from: "agent-one",
    to: "all",
    kind: "question",
    issue: 22,
    body: "This must not create an outside directory.",
  }, { commsDir }), /real directory/);

  assert.deepEqual(await readdir(outside), []);
});

test("read rejects impossible calendar dates in frontmatter", async (t) => {
  const commsDir = await temporaryDirectory(t);
  const sent = await sendMessage({
    thread: "invalid-date",
    from: "agent-one",
    to: "all",
    kind: "question",
    issue: 22,
    body: "Calendar date must be real.",
  }, { commsDir, now: new Date("2026-12-06T11:00:00.000Z") });

  const content = await readFile(sent.path, "utf8");
  await writeFile(
    sent.path,
    content.replace(
      "created_at: 2026-12-06T11:00:00.000Z",
      "created_at: 2026-02-31T10:00:00.000Z",
    ),
  );
  await assert.rejects(
    readMessage("invalid-date", sent.filename, { commsDir }),
    /valid UTC ISO-8601 calendar timestamp/,
  );
});
