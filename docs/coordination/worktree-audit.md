# Read-only Git worktree audit

The audit script reports the current local worktree inventory, detects multiple task worktrees whose branch names follow the `agent/{agent_id}/issue-N` task-branch convention, and checks whether each accessible non-bare worktree is clean or dirty. It never mutates branches, worktrees, or repository state.

## Run

From any checkout of the repository:

```powershell
python scripts/coordination/audit_worktrees.py
python scripts/coordination/audit_worktrees.py --json
python scripts/coordination/audit_worktrees.py --repo "S:\Work\Git\fuzzy-spork" --json
python -m unittest discover -s tests -p "test_audit_worktrees.py" -v
```

Exit codes:

- `0`: audit completed without duplicate Issue ownership or inspection errors. Dirty worktrees are reported but do not by themselves make the audit incomplete.
- `1`: one or more Issues are represented by multiple local worktrees, or one or more worktrees could not be inspected.
- `2`: the initial Git worktree-list invocation failed, its inventory was empty, or porcelain parsing failed.

The script uses argument arrays and never invokes a shell. Bare worktrees are identified but not passed to `git status`. A non-bare record without `HEAD` or without a branch/detached identity is an inspection error. Git inventory and status commands have a 15-second timeout; timeouts fail closed. Empty worktree inventory is rejected rather than reported as a successful audit. Human-readable output includes `bare`, `locked` and `prunable` flags.

Unavailable paths and per-worktree status failures are reported explicitly. They are not proof that the corresponding task is safe to reclaim. A coordinator must still inspect the runtime session, branch, uncommitted changes, and latest checkpoint before any handoff.

## CI

The existing `.github/workflows/role-quota-tests.yml` workflow is now named **Project CI** and retains the required `Node.js 22` and `Node.js 24` check contexts. It runs on every pull request and pushes to `main`, `develop`, and `agent/**`. Both matrix jobs run all nested Node.js `*.test.mjs` suites, Python `test_*.py` suites, and the worktree auditor compile check. When `package.json` and `package-lock.json` are present, the workflow runs `npm ci` before the Node tests. When `scripts/validate-agent-swarm.mjs` exists, the workflow runs `npm run validate:swarm` after the Node tests.
