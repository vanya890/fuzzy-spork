#!/usr/bin/env python3
"""Read-only audit of Git worktrees and duplicate task-branch ownership."""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from collections import defaultdict
from dataclasses import asdict, dataclass, replace
from pathlib import Path
from typing import Callable, Iterable

ISSUE_BRANCH_RE = re.compile(r"^agent/[^/]+/issue-(\d+)$")
GIT_COMMAND_TIMEOUT_SECONDS = 15


@dataclass(frozen=True)
class Worktree:
    path: str
    head: str | None = None
    branch: str | None = None
    detached: bool = False
    bare: bool = False
    locked: bool = False
    prunable: bool = False
    issue_number: int | None = None
    available: bool = False
    dirty: bool | None = None
    inspection_error: str | None = None


def parse_worktrees(
    porcelain: str,
    path_exists: Callable[[str], bool] = lambda value: Path(value).is_dir(),
) -> list[Worktree]:
    """Parse `git worktree list --porcelain`; unknown fields are ignored."""
    records: list[Worktree] = []

    for block in re.split(r"\r?\n\s*\r?\n", porcelain.strip()):
        if not block.strip():
            continue

        values: dict[str, str | bool] = {}
        for line in block.splitlines():
            if line == "detached":
                values["detached"] = True
            elif line == "bare":
                values["bare"] = True
            elif line.startswith("locked"):
                values["locked"] = True
            elif line.startswith("prunable"):
                values["prunable"] = True
            elif " " in line:
                key, value = line.split(" ", 1)
                if key in {"worktree", "HEAD", "branch"}:
                    values[key] = value.strip()

        path = values.get("worktree")
        if not isinstance(path, str) or not path:
            raise ValueError("worktree record is missing its path")

        branch_ref = values.get("branch")
        branch = str(branch_ref).removeprefix("refs/heads/") if branch_ref else None
        match = ISSUE_BRANCH_RE.fullmatch(branch or "")
        issue_number = int(match.group(1)) if match else None
        records.append(
            Worktree(
                path=path,
                head=str(values["HEAD"]) if values.get("HEAD") else None,
                branch=branch,
                detached=bool(values.get("detached", False)),
                bare=bool(values.get("bare", False)),
                locked=bool(values.get("locked", False)),
                prunable=bool(values.get("prunable", False)),
                issue_number=issue_number,
                available=path_exists(path),
            )
        )

    return records


def find_issue_conflicts(worktrees: Iterable[Worktree]) -> list[dict[str, object]]:
    """Return Issues represented by more than one local worktree."""
    by_issue: dict[int, list[Worktree]] = defaultdict(list)
    for worktree in worktrees:
        if worktree.issue_number is not None:
            by_issue[worktree.issue_number].append(worktree)

    conflicts = []
    for issue_number, owners in sorted(by_issue.items()):
        if len(owners) > 1:
            conflicts.append(
                {
                    "issue_number": issue_number,
                    "worktrees": [
                        {"path": owner.path, "branch": owner.branch, "head": owner.head}
                        for owner in owners
                    ],
                }
            )
    return conflicts


def audit_repository(repo: str) -> dict[str, object]:
    result = subprocess.run(
        ["git", "worktree", "list", "--porcelain"],
        cwd=repo,
        check=True,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=GIT_COMMAND_TIMEOUT_SECONDS,
    )
    if not result.stdout.strip():
        raise ValueError("git worktree list returned an empty worktree inventory")

    worktrees = parse_worktrees(result.stdout)
    if not worktrees:
        raise ValueError("git worktree list returned an empty worktree inventory")

    inspected: list[Worktree] = []
    for worktree in worktrees:
        if not worktree.available:
            inspected.append(
                replace(worktree, inspection_error="worktree path is unavailable")
            )
            continue
        if worktree.bare:
            inspected.append(worktree)
            continue
        if not worktree.head:
            inspected.append(
                replace(worktree, inspection_error="worktree record is missing HEAD")
            )
            continue
        if not worktree.branch and not worktree.detached:
            inspected.append(
                replace(
                    worktree,
                    inspection_error="worktree record is missing branch or detached identity",
                )
            )
            continue

        try:
            status = subprocess.run(
                [
                    "git",
                    "-C",
                    worktree.path,
                    "status",
                    "--porcelain",
                    "--untracked-files=normal",
                ],
                check=True,
                capture_output=True,
                text=True,
                encoding="utf-8",
                timeout=GIT_COMMAND_TIMEOUT_SECONDS,
            )
            inspected.append(replace(worktree, dirty=bool(status.stdout.strip())))
        except (OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
            detail = getattr(error, "stderr", None)
            if isinstance(detail, bytes):
                detail = detail.decode("utf-8", errors="replace")
            inspected.append(
                replace(worktree, inspection_error=(detail or str(error)).strip())
            )

    worktrees = inspected
    conflicts = find_issue_conflicts(worktrees)
    warnings = [
        f"worktree inspection failed for {item.path}: {item.inspection_error}"
        for item in worktrees
        if item.inspection_error
    ]
    return {
        "ok": not conflicts and not warnings,
        "worktrees": [asdict(item) for item in worktrees],
        "conflicts": conflicts,
        "warnings": warnings,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Read-only audit of Git worktrees and duplicate Issue ownership."
    )
    parser.add_argument("--repo", default=".", help="Git repository path (default: current directory)")
    parser.add_argument("--json", action="store_true", help="print stable JSON output")
    args = parser.parse_args(argv)

    try:
        report = audit_repository(args.repo)
    except (
        OSError,
        subprocess.CalledProcessError,
        subprocess.TimeoutExpired,
        ValueError,
    ) as error:
        print(f"worktree audit failed: {error}", file=sys.stderr)
        return 2

    if args.json:
        print(json.dumps(report, indent=2, sort_keys=True))
    else:
        for item in report["worktrees"]:
            state = "detached" if item["detached"] else (item["branch"] or "branch unknown")
            availability = "available" if item["available"] else "MISSING"
            cleanliness = (
                "bare" if item["bare"]
                else "dirty" if item["dirty"] is True
                else "clean" if item["dirty"] is False
                else "unknown"
            )
            flags = [
                name
                for name, enabled in (
                    ("bare", item["bare"]),
                    ("locked", item["locked"]),
                    ("prunable", item["prunable"]),
                )
                if enabled
            ]
            flag_text = ",".join(flags) if flags else "none"
            print(
                f"{item['path']} | {state} | HEAD={item['head'] or 'unknown'} "
                f"| {availability} | {cleanliness} | flags={flag_text}"
            )
        for conflict in report["conflicts"]:
            owners = ", ".join(
                f"{item['branch'] or 'detached'} ({item['path']})"
                for item in conflict["worktrees"]
            )
            print(f"CONFLICT: Issue #{conflict['issue_number']} has multiple worktrees: {owners}")
        for warning in report["warnings"]:
            print(f"WARNING: {warning}")
        if report["ok"]:
            print("No duplicate Issue worktree ownership or inspection errors detected.")

    return 1 if report["conflicts"] or report["warnings"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
