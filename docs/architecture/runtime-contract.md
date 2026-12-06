# Контракт оркестратора и runtime-адаптера

## 1. Цель

Оркестратор должен быть заменяемым: его логика не должна зависеть от конкретной модели, CLI или MCP. Все внешние механизмы выполнения скрываются за Runtime Adapter. GitHub API скрывается за Task Store Adapter.

Этот документ задаёт логический контракт. Это не готовая реализация API и не обещание, что какой-либо адаптер уже подключён.

## 2. Runtime Adapter

Минимальные операции:

| Операция | Вход | Результат |
|---|---|---|
| listAgents | Без аргументов | Подтверждённые agent_id, capabilities, capacity и статус |
| startAgent | Роль, Issue, scope, base SHA, branch/worktree, инструкции | runtime_session_id и подтверждение фактического запуска |
| getSession | runtime_session_id | Текущий статус, heartbeat, выход и ошибки |
| cancelSession | runtime_session_id | Подтверждение graceful cancellation |
| getCapabilities | agent_id | Поддерживаемые инструменты, модели и ограничения |
| healthCheck | Без аргументов | Доступность runner/provider и время последнего успешного ответа |

### Минимальная структура агента

~~~json
{
  "agent_id": "gameplay-implementer-01",
  "capabilities": ["gameplay", "rust", "testing"],
  "capacity": 1,
  "runtime": "provider-adapter-name",
  "status": "running",
  "runtime_session_id": "session-identifier",
  "heartbeat_at": "2026-12-06T10:00:00Z"
}
~~~

### Структура запуска

~~~json
{
  "task_id": "FS-42",
  "role": "implementer",
  "agent_id": "gameplay-implementer-01",
  "issue_url": "https://github.com/vanya890/fuzzy-spork/issues/42",
  "base_sha": "full-commit-sha",
  "branch": "agent/gameplay-implementer-01/issue-42",
  "worktree": "runtime-managed-path",
  "scope": ["game/player", "tests/player"],
  "instructions": [
    "Read AGENTS.md",
    "Read the task and linked architecture decisions"
  ]
}
~~~

Все значения выше — иллюстративные. Секреты и credentials никогда не входят в payload.

## 3. Требование подтверждения делегирования

Успешная отправка запроса — только acknowledgement. Координатор считает запуск подтверждённым, если получил:

- стабильный agent_id;
- непустой runtime_session_id;
- статус running или подтверждённый переход к нему;
- подтверждение конкретной задачи и рабочей области.

Если делегирование pending, timeout, unverified или failed, координатор не должен создавать дублирующий запуск без проверки списка действующих сессий.

## 4. Task Store Adapter

Минимальный набор операций:

- listReadyTasks и getTask;
- claimTask и renewLease;
- updateStatus и appendEvent;
- addDependency и resolveDependency;
- attachPullRequest и attachCheckRun;
- closeTask при выполненном Definition of Done.

GitHub Issue number — внешний task ID. Любое локальное кеширование должно быть восстанавливаемым и не может стать единственной копией данных.

## 5. Workspace Adapter

Минимальные операции:

- создать отдельную ветку от актуального base SHA;
- создать worktree для конкретного agent_id/task_id;
- получить git status, HEAD, diff и незакоммиченные файлы;
- обновить base безопасным способом;
- удалить только собственное чистое рабочее дерево после подтверждённой интеграции.

Нельзя использовать общий рабочий каталог двух параллельных исполнителей. Нет подтверждённого handoff — нет права перезаписывать или удалять worktree.

## 6. Coordinator loop

Целевой цикл:

1. Acquire exclusive coordinator lease.
2. Проверить GitHub API и Runtime Adapter health.
3. Восстановить активные claims и сессии.
4. Найти задачи ready и проверить дубликаты/зависимости.
5. Получить актуальный набор активных агентов.
6. Рассчитать квоты ролей и назначить свободные задачи.
7. Подтвердить фактический запуск каждого агента.
8. Следить за событиями завершения, heartbeat и блокировками.
9. Передать завершённые результаты reviewer/verifier.
10. Отправить совместимые PR integrator.
11. Сохранить метрики, освободить lease и завершить цикл.

Если GitHub или runtime недоступен, создание новых claims приостанавливается. Не продолжай распределение по устаревшему кешу.

## 7. Идемпотентность и повторы

Каждая операция изменения имеет operation_id/idempotency key. Повторный запрос с тем же ключом не должен создавать вторую задачу, сессию, комментарий или integration PR.

Retry должен быть ограниченным и учитывать классификацию ошибок: transient, rate-limit, permission, invalid input, conflict, provider unavailable. Бесконечные повторы запрещены.

## 8. Наблюдаемость

Каждая задача должна связывать Issue, agent_id, runtime_session_id, branch, worktree, base SHA, head SHA, PR и CI run. Логи не должны содержать секреты.

Минимальные метрики: queue depth, active agents, quota by role, task duration, weighted load, stale leases, retry count, review turnaround, PR batch size, merge failure rate и token/time budget.
