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

The script uses argument arrays and never invokes a shell. Bare worktrees are identified but not passed to `git status`. A non-bare record without `HEAD` is an inspection error. Empty worktree inventory is rejected rather than reported as a successful audit. Human-readable output includes `bare`, `locked` and `prunable` flags.

Unavailable paths and per-worktree status failures are reported explicitly. They are not proof that the corresponding task is safe to reclaim. A coordinator must still inspect the runtime session, branch, uncommitted changes, and latest checkpoint before any handoff.

## CI

`.github/workflows/project-ci.yml` runs on every pull request and on pushes to `main`/`develop`. It publishes the required `Node.js 22` and `Node.js 24` check contexts. Each job runs Node.js test suites and Python test suites when present, plus a compile check for the worktree auditor, using Python 3.13.
