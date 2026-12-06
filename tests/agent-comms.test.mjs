import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  listMessages,
  readMessage,
  resolveCommsRoot,
  sendMessage,
} from "../scripts/coordination/agent-comms.mjs";

const scriptPath = fileURLToPath(new URL("../scripts/coordination/agent-comms.mjs", import.meta.url));
const fixedDate = new Date("2026-12-06T10:40:00.000Z");

async function temporaryDirectory(prefix = "fuzzy-spork-comms-") {
  return mkdtemp(path.join(tmpdir(), prefix));
}

test("send, list and read round-trip a message using the documented frontmatter", async () => {
  const root = await temporaryDirectory();
  try {
    const sent = await sendMessage({
      root,
      thread: "issue-22",
      from: "agent-alpha",
      to: "all",
      issue: 22,
      kind: "question",
      body: "Can someone review the CLI contract?\nSecond line.",
      now: fixedDate,
      idFactory: () => "abcdef",
    });

    assert.equal(sent.filename, "20261206T104000000Z_agent-alpha_abcdef.md");
    const names = await listMessages({ root, thread: "issue-22" });
    assert.deepEqual(names, [sent.filename]);

    const message = await readMessage({ root, thread: "issue-22", name: sent.filename });
    assert.deepEqual(message.metadata, {
      thread: "issue-22",
      from: "agent-alpha",
      to: "all",
      issue: 22,
      kind: "question",
      created_at: fixedDate.toISOString(),
    });
    assert.equal(message.body, "Can someone review the CLI contract?\nSecond line.");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("AGENT_COMMS_DIR overrides Git root resolution", () => {
  const cwd = path.join(path.sep, "repo", "worktree");
  const override = path.join("..", "shared-comms");
  const actual = resolveCommsRoot({ cwd, env: { AGENT_COMMS_DIR: override } });
  assert.equal(actual, path.resolve(cwd, override));
});

test("linked worktrees resolve to the shared repository root", async () => {
  const parent = await temporaryDirectory("fuzzy-spork-git-");
  const repository = path.join(parent, "repository");
  const worktree = path.join(parent, "linked-worktree");
  try {
    await mkdir(repository);
    execFileSync("git", ["init", repository], { stdio: "ignore" });
    execFileSync("git", ["-C", repository, "config", "user.name", "Test Agent"]);
    execFileSync("git", ["-C", repository, "config", "user.email", "agent@example.invalid"]);
    await writeFile(path.join(repository, "README.md"), "test\n", "utf8");
    execFileSync("git", ["-C", repository, "add", "README.md"]);
    execFileSync("git", ["-C", repository, "commit", "-m", "initial"], { stdio: "ignore" });
    execFileSync("git", ["-C", repository, "worktree", "add", "-b", "agent/test", worktree], { stdio: "ignore" });

    assert.equal(resolveCommsRoot({ cwd: worktree, env: {} }), path.join(repository, ".agent-comms"));
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});

test("rejects path traversal and invalid identifiers", async () => {
  const root = await temporaryDirectory();
  try {
    await assert.rejects(
      sendMessage({
        root,
        thread: "../outside",
        from: "agent-alpha",
        to: "all",
        issue: null,
        kind: "question",
        body: "Do not escape the message root.",
      }),
      /thread must contain/,
    );
    await assert.rejects(
      sendMessage({
        root,
        thread: "safe-thread",
        from: "agent-alpha",
        to: "../outside",
        issue: null,
        kind: "question",
        body: "Do not escape the message root.",
      }),
      /to must contain/,
    );
    await assert.rejects(
      readMessage({ root, thread: "safe-thread", name: "../../outside.md" }),
      /message filename/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("exclusive creation retries a filename collision instead of overwriting", async () => {
  const root = await temporaryDirectory();
  let nextId = 0;
  const idFactory = () => ["abcdef", "123456"][nextId++] ?? "654321";
  const input = {
    root,
    thread: "collision-test",
    from: "agent-alpha",
    to: "all",
    issue: null,
    kind: "answer",
    body: "immutable message",
    now: fixedDate,
    idFactory,
  };
  try {
    const first = await sendMessage(input);
    nextId = 0;
    const second = await sendMessage(input);
    assert.notEqual(first.filename, second.filename);
    assert.equal((await readFile(first.path, "utf8")).includes("immutable message"), true);
    assert.equal((await listMessages({ root, thread: "collision-test" })).length, 2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("list is stable and ignores non-message files", async () => {
  const root = await temporaryDirectory();
  try {
    await sendMessage({
      root, thread: "ordered", from: "agent-a", to: "all", issue: 1,
      kind: "answer", body: "later", now: new Date("2026-12-06T10:42:00.000Z"),
      idFactory: () => "bbbbbb",
    });
    await sendMessage({
      root, thread: "ordered", from: "agent-a", to: "all", issue: 1,
      kind: "answer", body: "earlier", now: new Date("2026-12-06T10:41:00.000Z"),
      idFactory: () => "aaaaaa",
    });
    await writeFile(path.join(root, "messages", "ordered", "README.txt"), "not a message");
    const names = await listMessages({ root, thread: "ordered" });
    assert.equal(names.length, 2);
    assert.ok(names[0].includes("104100000Z"));
    assert.ok(names[1].includes("104200000Z"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("read rejects malformed or duplicate YAML frontmatter", async () => {
  const root = await temporaryDirectory();
  try {
    const sent = await sendMessage({
      root, thread: "malformed", from: "agent-a", to: "all", issue: null,
      kind: "question", body: "body", now: fixedDate, idFactory: () => "abcdef",
    });
    await writeFile(sent.path, "---\nthread: malformed\nthread: overwritten\n---\nbody\n");
    await assert.rejects(
      readMessage({ root, thread: "malformed", name: sent.filename }),
      /Duplicate YAML frontmatter key/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("read rejects a thread symlink that escapes the messages directory", async (t) => {
  const root = await temporaryDirectory();
  const outside = await temporaryDirectory("fuzzy-spork-outside-");
  try {
    await mkdir(path.join(root, "messages"), { recursive: true });
    try {
      await symlink(outside, path.join(root, "messages", "linked"), "junction");
    } catch (error) {
      t.skip("Symlink creation is unavailable in this environment: " + error.message);
      return;
    }
    await assert.rejects(listMessages({ root, thread: "linked" }), /symlink or file/);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test("CLI exposes help and supports send/list/read using the environment override", async () => {
  const root = await temporaryDirectory();
  const env = { ...process.env, AGENT_COMMS_DIR: root };
  try {
    const helpResult = spawnSync(process.execPath, [scriptPath, "--help"], { encoding: "utf8" });
    assert.equal(helpResult.status, 0, helpResult.stderr);
    assert.match(helpResult.stdout, /Local agent communication CLI/);

    const sent = spawnSync(process.execPath, [
      scriptPath, "send", "--thread", "cli-test", "--from", "agent-cli",
      "--to", "all", "--issue", "22", "--kind", "decision", "--body", "CLI works",
    ], { encoding: "utf8", env });
    assert.equal(sent.status, 0, sent.stderr);
    const filename = sent.stdout.trim().split("/").at(-1);

    const listed = spawnSync(process.execPath, [scriptPath, "list", "--thread", "cli-test"], { encoding: "utf8", env });
    assert.equal(listed.status, 0, listed.stderr);
    assert.equal(listed.stdout.trim(), filename);

    const read = spawnSync(process.execPath, [scriptPath, "read", "--thread", "cli-test", "--name", filename], { encoding: "utf8", env });
    assert.equal(read.status, 0, read.stderr);
    assert.match(read.stdout, /CLI works/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("read rejects unsafe issue integers and malformed UTC timestamps", async () => {
  const root = await temporaryDirectory();
  try {
    const sent = await sendMessage({
      root, thread: "bad-metadata", from: "agent-a", to: "all", issue: null,
      kind: "question", body: "body", now: fixedDate, idFactory: () => "abcdef",
    });
    let source = await readFile(sent.path, "utf8");
    await writeFile(sent.path, source.replace("issue: null", "issue: 9007199254740992"));
    await assert.rejects(
      readMessage({ root, thread: "bad-metadata", name: sent.filename }),
      /positive safe integer/,
    );

    await writeFile(sent.path, source.replace("created_at: " + fixedDate.toISOString(), "created_at: yesterday"));
    await assert.rejects(
      readMessage({ root, thread: "bad-metadata", name: sent.filename }),
      /UTC ISO-8601/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("CLI accepts a body file and an Issue-less message", async () => {
  const root = await temporaryDirectory();
  const bodyFile = path.join(root, "message-body.md");
  try {
    await writeFile(bodyFile, "Message from a file.\nSecond line.\n", "utf8");
    const result = spawnSync(process.execPath, [
      scriptPath, "send", "--thread", "body-file-test", "--from", "agent-cli",
      "--to", "all", "--issue", "none", "--kind", "answer", "--body-file", bodyFile,
    ], {
      encoding: "utf8",
      env: { ...process.env, AGENT_COMMS_DIR: root },
    });
    assert.equal(result.status, 0, result.stderr);
    const filename = result.stdout.trim().split("/").at(-1);
    const message = await readMessage({ root, thread: "body-file-test", name: filename });
    assert.equal(message.metadata.issue, null);
    assert.equal(message.body, "Message from a file.\nSecond line.");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
