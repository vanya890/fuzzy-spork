# Проверка задач перед назначением

## Назначение

`scripts/validate-issue.mjs` проверяет заполнение стандартного шаблона `.github/ISSUE_TEMPLATE/agent-task.md`. Это ранний фильтр качества входящих задач, а не координатор и не механизм блокировки.

## Локальный запуск

Проверить Markdown-файл:

```powershell
node scripts/validate-issue.mjs --file .\task.md
```

Проверить текст из stdin:

```powershell
Get-Content .\task.md -Raw | node scripts/validate-issue.mjs
```

Запустить тесты:

```powershell
node --test tests/issue-validator/*.test.mjs
```

Для GitHub Actions используется тот же валидатор. На событиях `issues.opened`, `issues.edited` и `issues.reopened` скрипт читает `issue.body` из event payload и записывает результат в лог workflow и Step Summary только для задач с префиксом `[task]` в заголовке. На pull request и push запускаются unit-тесты на Node.js 22 и 24; имена check contexts совпадают с обязательными проверками `develop`.

## Что проверяется

- обязательные разделы шаблона;
- HTML-комментарии не могут подменять видимое содержимое задачи; inline code, fenced code и экранированные обратные кавычки обрабатываются как буквальный текст;
- поля `Blocks`, `Blocked by` и `Related` должны быть отдельными уникальными пунктами списка;
- содержимое цели и контекста;
- хотя бы один непустой критерий приёмки в формате checklist;
- ожидаемые области и явный список того, что исключено из scope;
- поля `Blocks`, `Blocked by`, `Related`;
- приоритет P0–P3 и оценка 1/2/3/5 points;
- обязательные элементы handoff checklist.

Валидатор не исполняет содержимое Issue, не обращается к сети и не требует сторонних пакетов.

## Ограничения

Workflow для события Issue сообщает результат проверки в своём run, но не блокирует назначение задачи и не меняет labels/comments. Это намеренно: GitHub Actions issue event не является атомарным claim-механизмом. Единственный coordinator/dispatcher, duplicate detection, leases и runtime verification остаются отдельными задачами. Ошибка workflow не должна трактоваться как доказательство, что claim свободен или что задача автоматически заблокирована.
