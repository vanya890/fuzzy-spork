import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateIssueBody } from "../../scripts/validate-issue.mjs";

const validIssue = `## Цель

Добавить проверяемый валидатор задач для роя.

## Контекст

Сейчас шаблон не проверяется автоматически, поэтому неполные задачи могут попасть в очередь.

## Критерии приёмки

- [ ] Валидные задачи проходят проверку.
- [ ] Ошибки содержат название проблемного поля.

## Scope

**Ожидаемые области/файлы:**

- scripts/validate-issue.mjs
- tests/issue-validator/

**Явно вне scope:**

- Изменение coordinator runtime.
- Изменение игровых подсистем.

## Зависимости

- Blocks:
- Blocked by: #4
- Related: #8

## Приоритет и оценка

- Priority: P1
- Estimate: 2 points

## Предположения и риски

Валидатор является предварительной проверкой и не обеспечивает атомарность claims.

## Требуемый результат

- [ ] Анализ/план
- [ ] Реализация
- [ ] Независимое ревью
- [ ] Верификация тестов/CI
- [ ] Документация и handoff
`;

test("accepts a complete task issue", () => assert.deepEqual(validateIssueBody(validIssue), []));
test("CLI validates issue event payloads", async () => {
  const directory = await mkdtemp(join(tmpdir(), "fuzzy-spork-issue-validator-"));
  const eventPath = join(directory, "event.json");
  try {
    await writeFile(eventPath, JSON.stringify({ issue: { body: validIssue } }), "utf8");
    const result = spawnSync(process.execPath, ["scripts/validate-issue.mjs", "--event-file", eventPath], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /validation: PASS/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("CLI accepts valid Markdown from stdin", () => {
  const result = spawnSync(process.execPath, ["scripts/validate-issue.mjs"], { input: validIssue, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /validation: PASS/);
});
test("rejects an empty body", () => assert.match(validateIssueBody("")[0], /empty/i));
test("preserves backslash-escaped HTML comment openers", () => {
  const slash = String.fromCharCode(92);
  const replacement = "Literal escaped marker: " + slash + "<!-- remains visible context.";
  const issue = validIssue.replace("Сейчас шаблон не проверяется автоматически, поэтому неполные задачи могут попасть в очередь.", replacement);
  assert.deepEqual(validateIssueBody(issue), []);
});
test("does not treat backslash-escaped backticks as code delimiters", () => {
  const tick = String.fromCharCode(96);
  const slash = String.fromCharCode(92);
  const replacement = "A literal escaped tick: " + slash + tick + " followed by visible context.";
  const issue = validIssue.replace("Сейчас шаблон не проверяется автоматически, поэтому неполные задачи могут попасть в очередь.", replacement);
  assert.deepEqual(validateIssueBody(issue), []);
});
test("preserves inline code spans containing comment markers", () => {
  const tick = String.fromCharCode(96);
  const replacement = "Use " + tick + "<!--" + tick + " literally.\n"
    + tick + "example\n## Цель\n" + tick + " is not a section.";
  const issue = validIssue.replace("Сейчас шаблон не проверяется автоматически, поэтому неполные задачи могут попасть в очередь.", replacement);
  assert.deepEqual(validateIssueBody(issue), []);
});
test("requires dependency fields as anchored list items", () => {
  const issue = validIssue
    .replace("- Blocks:", "No dependencies; labels Blocks:")
    .replace("- Blocked by: #4", "Not Blocked by: #4");
  const errors = validateIssueBody(issue);
  assert.ok(errors.some((error) => error.includes('missing "Blocks:"')));
  assert.ok(errors.some((error) => error.includes('missing "Blocked by:"')));
});
test("rejects duplicate dependency fields", () => {
  const issue = validIssue.replace("- Blocks:", "- Blocks:\n- Blocks: #99");
  assert.ok(validateIssueBody(issue).some((error) => error.includes('duplicate "Blocks:"')));
});
test("preserves literal HTML comments inside fenced code blocks", () => {
  const issue = validIssue.replace("Сейчас шаблон не проверяется автоматически, поэтому неполные задачи могут попасть в очередь.", "Пример:\n```md\n<!-- literal example -->\n## Цель\n```\nВидимый контекст.");
  assert.deepEqual(validateIssueBody(issue), []);
});
test("rejects task sections hidden inside HTML comments", () => {
  const hiddenIssue = "<!--\n" + validIssue + "\n-->";
  const errors = validateIssueBody(hiddenIssue);
  assert.ok(errors.some((error) => error.includes("Missing required section")));
});
test("ignores headings inside fenced code blocks", () => {
  const issue = validIssue.replace("Сейчас шаблон не проверяется автоматически, поэтому неполные задачи могут попасть в очередь.", "Пример входных данных:\n```md\n## Цель\n```");
  assert.deepEqual(validateIssueBody(issue), []);
});
test("rejects duplicate required sections", () => {
  const issue = validIssue + "\n## Цель\n\nЕщё одна цель.\n";
  assert.ok(validateIssueBody(issue).some((error) => error.includes("Duplicate required section")));
});
test("rejects unfilled context prompts", () => {
  const issue = validIssue.replace("Сейчас шаблон не проверяется автоматически, поэтому неполные задачи могут попасть в очередь.", "Почему задача нужна?");
  assert.ok(validateIssueBody(issue).some((error) => error.includes("Контекст")));
});
test("reports missing required sections", () => {
  const errors = validateIssueBody(["## Цель", "", "Новая функция."].join("\n"));
  assert.ok(errors.some((error) => error.includes("## Контекст")));
  assert.ok(errors.some((error) => error.includes("## Scope")));
});
test("rejects placeholders in goal and acceptance criteria", () => {
  const issue = validIssue.replace("Добавить проверяемый валидатор задач для роя.", "Заполнить до назначения задачи").replace("Валидные задачи проходят проверку.", "Критерий 1");
  const errors = validateIssueBody(issue);
  assert.ok(errors.some((error) => error.includes("Цель")));
  assert.ok(errors.some((error) => error.includes("Критерии приёмки")));
});
test("requires explicit expected and excluded scope", () => {
  const issue = validIssue.replace("- Изменение coordinator runtime.", "Заполнить до назначения задачи").replace("- Изменение игровых подсистем.", "Заполнить до назначения задачи");
  assert.ok(validateIssueBody(issue).some((error) => error.includes("out-of-scope")));
});
test("rejects unsupported priority and estimate", () => {
  const issue = validIssue.replace("Priority: P1", "Priority: P9").replace("Estimate: 2 points", "Estimate: 8 points");
  const errors = validateIssueBody(issue);
  assert.ok(errors.some((error) => error.includes("Priority")));
  assert.ok(errors.some((error) => error.includes("Estimate")));
});
test("requires all handoff deliverables", () => {
  const issue = validIssue.replace("- [ ] Независимое ревью" + String.fromCharCode(10), "");
  assert.ok(validateIssueBody(issue).some((error) => error.includes("Независимое ревью")));
});
test("requires an acceptance checklist", () => {
  const issue = validIssue.replace("- [ ] Валидные задачи проходят проверку.", "Текст без чекбокса.").replace("- [ ] Ошибки содержат название проблемного поля.", "Ещё обычный текст.");
  assert.ok(validateIssueBody(issue).some((error) => error.includes("criterion")));
});
