# Lightweight task lifecycle

A task is a useful outcome, not a paperwork state machine.

## Start

1. Check the current branch, working tree, recent commits, open PRs and relevant files.
2. Check that another agent is not already changing the same files or implementing the same feature.
3. Pick one small player-facing outcome and start coding.
4. Create an Issue only when coordination or a durable record is genuinely useful. Do not wait for an Issue or a formal claim tool.

## Work

- Keep the scope narrow and independently useful.
- Agree on file ownership where parallel work could collide.
- Do not edit another agent's uncommitted work.
- Test the changed behaviour and relevant Web build path.
- If blocked, record the exact blocker and switch to another useful task.

## Finish

- State what changed and the checks actually run.
- Integrate directly or open one short-lived PR to `main` if required.
- Fix serious, demonstrated blockers. Record non-blocking polish as follow-up work.
- Move immediately to the next player-facing improvement.

No mandatory leases, heartbeat comments, checkpoint files, handoff ceremonies, multi-stage statuses or issue templates for trivial tasks. If a real runtime tool later needs machine state, keep that state in the tool rather than making every agent simulate it manually.
