#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const REQUIRED_SECTIONS = ["Цель", "Контекст", "Критерии приёмки", "Scope", "Зависимости", "Приоритет и оценка", "Предположения и риски", "Требуемый результат"];
const REQUIRED_DELIVERABLES = ["Анализ/план", "Реализация", "Независимое ревью", "Верификация тестов/CI", "Документация и handoff"];
const PLACEHOLDERS = [
  /^\s*Заполнить(?:\s|$)/i,
  /^\s*Критерий\s+\d+\s*$/i,
  /^\s*(?:TODO|TBD|FIXME)\s*$/i,
  /^\s*Какой проверяемый результат должен появиться\??\s*$/i,
  /^\s*Почему задача нужна\??\s*$/i,
  /^\s*Отделите подтверждённые факты от предположений\.?\s*$/i,
];
const BACKTICK = String.fromCharCode(96);
const BACKSLASH = String.fromCharCode(92);
const FENCE_PATTERN = new RegExp("^ {0,3}(" + BACKTICK + "{3,}|~{3,})(.*)$");

function isEscapedCharacter(line, index) {
  let backslashes = 0;
  for (let cursor = index - 1; cursor >= 0 && line[cursor] === BACKSLASH; cursor -= 1) backslashes += 1;
  return backslashes % 2 === 1;
}

function findClosingBacktickRun(line, start, length) {
  let index = start;
  while (index < line.length) {
    const position = line.indexOf(BACKTICK, index);
    if (position < 0) return -1;
    let end = position;
    while (line[end] === BACKTICK) end += 1;
    if (end - position === length) return position;
    index = end;
  }
  return -1;
}

function stripHtmlComments(markdown) {
  const visible = [];
  let inComment = false;
  let fence = null;
  let inlineCodeTicks = 0;

  for (const line of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const fenceLine = line.match(FENCE_PATTERN);
    if (fence) {
      visible.push(line);
      if (
        fenceLine
        && fenceLine[1][0] === fence[0]
        && fenceLine[1].length >= fence.length
        && fenceLine[2].trim() === ""
      ) fence = null;
      continue;
    }
    if (!inComment && inlineCodeTicks === 0 && fenceLine) {
      fence = fenceLine[1];
      visible.push(line);
      continue;
    }

    let index = 0;
    let output = "";
    while (index < line.length) {
      if (inComment) {
        const end = line.indexOf("-->", index);
        if (end < 0) break;
        inComment = false;
        index = end + 3;
        continue;
      }

      if (inlineCodeTicks > 0) {
        const end = findClosingBacktickRun(line, index, inlineCodeTicks);
        if (end < 0) {
          output += " ".repeat(line.length - index);
          break;
        }
        output += " ".repeat(end + inlineCodeTicks - index);
        index = end + inlineCodeTicks;
        inlineCodeTicks = 0;
        continue;
      }

      if (line[index] === BACKTICK && isEscapedCharacter(line, index)) {
        output += BACKTICK;
        index += 1;
        continue;
      }

      if (line[index] === BACKTICK) {
        let end = index;
        while (line[end] === BACKTICK) end += 1;
        const runLength = end - index;
        const closing = findClosingBacktickRun(line, end, runLength);
        if (closing < 0) {
          output += " ".repeat(line.length - index);
          inlineCodeTicks = runLength;
          break;
        }
        output += " ".repeat(closing + runLength - index);
        index = closing + runLength;
        continue;
      }

      if (line.startsWith("<!--", index) && !isEscapedCharacter(line, index)) {
        inComment = true;
        index += 4;
        continue;
      }

      output += line[index];
      index += 1;
    }
    visible.push(output);
  }
  return visible.join("\n");
}

function sectionsOf(markdown) {
  const result = new Map();
  const counts = new Map();
  let active = null;
  let fence = null;
  for (const line of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const fenceLine = line.match(FENCE_PATTERN);
    if (fence) {
      if (
        fenceLine
        && fenceLine[1][0] === fence[0]
        && fenceLine[1].length >= fence.length
        && fenceLine[2].trim() === ""
      ) fence = null;
      continue;
    }
    if (fenceLine) {
      fence = fenceLine[1];
      continue;
    }
    const heading = line.match(/^##\s+(.+?)\s*#*\s*$/);
    if (heading) {
      active = heading[1].trim();
      counts.set(active, (counts.get(active) || 0) + 1);
      result.set(active, []);
    } else if (active) result.get(active).push(line);
  }
  return { sections: result, counts };
}

function placeholder(line) {
  const value = line.trim().replace(/^[-*]\s+/, "").replace(/^\[[ xX]\]\s+/, "").trim();
  return !value || PLACEHOLDERS.some((pattern) => pattern.test(value));
}

function contentLines(lines) {
  return lines.filter((line) => line.trim() && !/^\*\*[^*]+\*\*$/.test(line.trim()));
}

function validateIssueBody(markdown) {
  const errors = [];
  if (typeof markdown !== "string" || !markdown.trim()) return ["Issue body is empty."];

  const parsed = sectionsOf(stripHtmlComments(markdown));
  const sections = parsed.sections;
  for (const name of REQUIRED_SECTIONS) {
    if (!sections.has(name)) errors.push('Missing required section: "## ' + name + '".');
    if ((parsed.counts.get(name) || 0) > 1) errors.push('Duplicate required section: "## ' + name + '".');
  }
  if (errors.length) return errors;

  if (!contentLines(sections.get("Цель")).some((line) => !placeholder(line))) errors.push('Section "Цель" needs a concrete goal.');
  if (!contentLines(sections.get("Контекст")).some((line) => !placeholder(line))) errors.push('Section "Контекст" needs meaningful context.');

  const criteria = sections.get("Критерии приёмки")
    .map((line) => line.match(/^\s*-\s+\[\s*[xX]?\s*\]\s+(.+?)\s*$/))
    .filter(Boolean)
    .map((match) => match[1]);
  if (!criteria.length) errors.push('Section "Критерии приёмки" needs at least one "- [ ]" criterion.');
  else if (criteria.some(placeholder)) errors.push('Section "Критерии приёмки" contains an empty or placeholder criterion.');

  const scope = sections.get("Scope");
  const expected = scope.findIndex((line) => /Ожидаемые области\/файлы/i.test(line));
  const excluded = scope.findIndex((line) => /Явно вне scope/i.test(line));
  if (expected < 0) errors.push('Section "Scope" is missing "**Ожидаемые области/файлы:**".');
  if (excluded < 0) errors.push('Section "Scope" is missing "**Явно вне scope:**".');
  if (expected >= 0 && excluded >= 0) {
    if (expected >= excluded) errors.push('"Ожидаемые области/файлы" must precede "Явно вне scope".');
    else {
      if (!contentLines(scope.slice(expected + 1, excluded)).some((line) => !placeholder(line))) errors.push('"Scope" needs at least one expected area or file.');
      if (!contentLines(scope.slice(excluded + 1)).some((line) => !placeholder(line))) errors.push('"Scope" needs an explicit out-of-scope item.');
    }
  }

  const dependencyLines = sections.get("Зависимости");
  const dependencyFields = [
    { name: "Blocks:", pattern: /^\s*-\s*Blocks:\s*(.*?)\s*$/i },
    { name: "Blocked by:", pattern: /^\s*-\s*Blocked by:\s*(.*?)\s*$/i },
    { name: "Related:", pattern: /^\s*-\s*Related:\s*(.*?)\s*$/i },
  ];
  for (const field of dependencyFields) {
    const matches = dependencyLines.map((line) => line.match(field.pattern)).filter(Boolean);
    if (matches.length === 0) errors.push('Section "Зависимости" is missing "' + field.name + '".');
    else if (matches.length > 1) errors.push('Section "Зависимости" contains duplicate "' + field.name + '" fields.');
  }

  const sizing = sections.get("Приоритет и оценка").join("\n");
  if (!/^\s*-\s*Priority:\s*P[0-3]\s*$/im.test(sizing)) errors.push('Priority must be P0, P1, P2 or P3.');
  if (!/^\s*-\s*Estimate:\s*(?:1|2|3|5)\s+points\s*$/im.test(sizing)) errors.push('Estimate must be 1, 2, 3 or 5 points.');

  if (!contentLines(sections.get("Предположения и риски")).some((line) => !placeholder(line))) errors.push('Section "Предположения и риски" needs assumptions or a risk statement.');

  const deliverables = sections.get("Требуемый результат");
  for (const item of REQUIRED_DELIVERABLES) {
    const found = deliverables.some((line) => /^\s*-\s+\[\s*[xX]?\s*\]\s+/.test(line) && line.trim().endsWith(item));
    if (!found) errors.push('Section "Требуемый результат" is missing checklist item "' + item + '".');
  }
  return errors;
}

async function writeSummary(report) {
  const path = process.env.GITHUB_STEP_SUMMARY;
  if (path) {
    const { appendFile } = await import("node:fs/promises");
    await appendFile(path, report + "\n", "utf8");
  }
}

async function main(args) {
  let body;
  if (args.length === 1 && args[0] === "--help") {
    process.stdout.write("Usage: node scripts/validate-issue.mjs [--file path | --event-file path]\n");
    return 0;
  }
  if (args.length === 2 && args[0] === "--file") body = await readFile(args[1], "utf8");
  else if (args.length === 2 && args[0] === "--event-file") {
    const event = JSON.parse(await readFile(args[1], "utf8"));
    body = event.issue && event.issue.body;
    if (typeof body !== "string") throw new Error("Event payload does not contain issue.body.");
  } else if (args.length === 0) {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    body = Buffer.concat(chunks).toString("utf8");
  } else {
    process.stderr.write("Usage: node scripts/validate-issue.mjs [--file path | --event-file path]\n");
    return 2;
  }
  const errors = validateIssueBody(body);
  if (errors.length) {
    const report = ["## Issue task validation: FAIL"].concat(errors.map((error) => "- " + error)).join("\n");
    process.stderr.write(report + "\n");
    await writeSummary(report);
    return 1;
  }
  const report = "## Issue task validation: PASS\nAll required task sections and fields are present.";
  process.stdout.write(report + "\n");
  await writeSummary(report);
  return 0;
}

export { validateIssueBody };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }).catch(async (error) => {
    const message = "Issue validation could not run: " + error.message;
    process.stderr.write(message + "\n");
    await writeSummary("## Issue task validation: ERROR\n" + message);
    process.exitCode = 2;
  });
}
