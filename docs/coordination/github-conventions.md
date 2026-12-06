# Соглашения GitHub для роя

## 1. Назначение

GitHub — общая точка координации агентов, но не полноценная база блокировок. Issues хранят задачи и долговременные обсуждения, labels показывают текущий статус, PR содержит проверяемые изменения, CI подтверждает конкретные SHA, а runtime registry отвечает за активные сессии и leases.

Все записи должны иметь один канонический источник. Не заводить отдельную локальную доску с конкурирующими статусами.

## 2. Соглашения по labels

Labels создаются как часть bootstrap-этапа. До их фактического создания шаблоны не должны предполагать, что все метки уже существуют.

### Статусы

- status:proposed
- status:ready
- status:claimed
- status:in-progress
- status:blocked
- status:review
- status:verify
- status:integrating
- status:stale
- status:done
- status:dropped

У одной задачи одновременно должна быть одна основная status:* метка. Её обновляет координатор атомарно в рамках своего сериализованного цикла: удалить прежнюю метку, добавить новую и записать событие перехода.

### Роли

- role:coordinator
- role:planner
- role:implementer
- role:reviewer
- role:verifier
- role:commenter
- role:integrator

Ролевая метка указывает текущую основную ответственность Issue, но не заменяет agent_id и runtime_session_id.

### Приоритеты и типы

Приоритеты: priority:p0, priority:p1, priority:p2, priority:p3.

Типы можно расширять по мере развития игры: type:bug, type:feature, type:gameplay, type:architecture, type:performance, type:security, type:documentation, type:automation.

Не создавай label на каждое имя агента. Идентификаторы исполнителей — значения claim, а не бесконечно растущая таксономия меток.

## 3. Формат событий и комментариев

На каждом значимом переходе координатор оставляет один структурированный комментарий. Не публикуй heartbeat как комментарий.

~~~yaml
event: task-claimed
issue: 42
agent_id: gameplay-implementer-01
runtime_session_id: runtime-session-id
role: implementer
base_sha: full-commit-sha
branch: agent/gameplay-implementer-01/issue-42
scope:
  - game/player
lease_expires_at: ISO-8601 timestamp
~~~

Типы событий: task-claimed, task-progress, task-blocked, task-handoff, task-review-requested, task-verified, task-integrating, task-completed, task-dropped.

Событие — append-only запись истории. Текущий статус отражается labels, а действующий heartbeat — в runtime registry.

## 4. Обсуждение

Commenter отвечает только на вопрос, который требует ответа, суммирует факты или помогает принять решение. Каждый ответ должен содержать источник, конкретную рекомендацию или следующий шаг.

Review замечания должны быть привязаны к файлам и строкам, когда это возможно. Блокирующее замечание не считается закрытым после обещания исправить его: требуется изменение и повторная проверка.

## 5. Связи задач и PR

- Используй GitHub-поля blocked by / blocks / related или ссылки на номера Issues.
- PR должен перечислять все включённые Issues и исходные candidate PR.
- Итоговый integration PR должен содержать batch ID и полный список включённых commits.
- Candidate PR закрывается как superseded только после проверки, что его изменения присутствуют в финальном diff.
- Дубликаты закрываются с прямой ссылкой на каноническую задачу.

## 6. Ограничения согласованности

GitHub API не гарантирует compare-and-swap для произвольного набора labels/comments. Поэтому только один активный scheduler имеет право выдавать и освобождать claims. Параллельные workers могут читать Issue, но не могут независимо назначать себе одну задачу.

Если scheduler потерял lock или состояние неоднозначно, новые назначения приостанавливаются до восстановления консистентного снимка.
