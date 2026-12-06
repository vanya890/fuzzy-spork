"""Unit tests for the read-only worktree auditor."""

import subprocess
import unittest
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from unittest.mock import patch

from scripts.coordination.audit_worktrees import (
    GIT_COMMAND_TIMEOUT_SECONDS,
    audit_repository,
    find_issue_conflicts,
    main,
    parse_worktrees,
)


class ParseWorktreesTests(unittest.TestCase):
    def test_parses_regular_and_task_branches_in_paths_with_spaces(self):
        output = """worktree C:/repo
HEAD abc123
branch refs/heads/main

worktree C:/repo worktrees/issue-12
HEAD def456
branch refs/heads/agent/bot/issue-12
"""
        items = parse_worktrees(output, path_exists=lambda _: True)
        self.assertEqual(len(items), 2)
        self.assertEqual(items[0].branch, "main")
        self.assertIsNone(items[0].issue_number)
        self.assertEqual(items[1].path, "C:/repo worktrees/issue-12")
        self.assertEqual(items[1].issue_number, 12)
        self.assertTrue(items[1].available)

    def test_parses_detached_bare_locked_prunable_and_unknown_fields(self):
        output = """worktree C:/detached
HEAD abc123
detached
locked maintenance
prunable stale
future-field ignored

worktree C:/bare
bare
"""
        items = parse_worktrees(output, path_exists=lambda _: False)
        self.assertTrue(items[0].detached)
        self.assertTrue(items[0].locked)
        self.assertTrue(items[0].prunable)
        self.assertFalse(items[0].available)
        self.assertIsNone(items[0].branch)
        self.assertTrue(items[1].bare)

    def test_detects_multiple_worktrees_for_same_issue(self):
        output = """worktree C:/one
HEAD abc
branch refs/heads/agent/first/issue-7

worktree C:/two
HEAD def
branch refs/heads/agent/second/issue-7
"""
        conflicts = find_issue_conflicts(
            parse_worktrees(output, path_exists=lambda _: True)
        )
        self.assertEqual(len(conflicts), 1)
        self.assertEqual(conflicts[0]["issue_number"], 7)
        self.assertEqual(len(conflicts[0]["worktrees"]), 2)

    def test_ignores_non_agent_branch_with_issue_suffix(self):
        output = """worktree C:/docs
HEAD abc123
branch refs/heads/docs/issue-7
"""
        item = parse_worktrees(output, path_exists=lambda _: True)[0]
        self.assertIsNone(item.issue_number)

    def test_empty_input_is_valid_for_the_pure_parser(self):
        self.assertEqual(parse_worktrees(""), [])

    def test_partial_record_without_head_is_retained_for_audit(self):
        output = """worktree C:/partial
branch refs/heads/agent/bot/issue-13
"""
        item = parse_worktrees(output, path_exists=lambda _: True)[0]
        self.assertIsNone(item.head)
        self.assertEqual(item.issue_number, 13)

    def test_record_without_worktree_path_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "missing its path"):
            parse_worktrees("HEAD abc123\ndetached\n")


class AuditRepositoryTests(unittest.TestCase):
    @patch("scripts.coordination.audit_worktrees.Path.is_dir", return_value=True)
    @patch("scripts.coordination.audit_worktrees.subprocess.run")
    def test_reports_dirty_worktree_without_failing_audit(self, run, _is_dir):
        run.side_effect = [
            subprocess.CompletedProcess(
                ["git", "worktree", "list", "--porcelain"],
                0,
                stdout="worktree C:/repo\nHEAD abc123\nbranch refs/heads/main\n",
                stderr="",
            ),
            subprocess.CompletedProcess(
                ["git", "-C", "C:/repo", "status", "--porcelain", "--untracked-files=normal"],
                0,
                stdout=" M tracked.txt\n?? new.txt\n",
                stderr="",
            ),
        ]
        report = audit_repository("C:/repo")
        self.assertTrue(report["ok"])
        self.assertTrue(report["worktrees"][0]["dirty"])
        self.assertIsNone(report["worktrees"][0]["inspection_error"])

    @patch("scripts.coordination.audit_worktrees.Path.is_dir", return_value=True)
    @patch("scripts.coordination.audit_worktrees.subprocess.run")
    def test_reports_status_command_failure_as_incomplete_audit(self, run, _is_dir):
        run.side_effect = [
            subprocess.CompletedProcess(
                ["git", "worktree", "list", "--porcelain"],
                0,
                stdout="worktree C:/repo\nHEAD abc123\nbranch refs/heads/main\n",
                stderr="",
            ),
            subprocess.CalledProcessError(
                128,
                ["git", "-C", "C:/repo", "status"],
                stderr="fatal: not a git repository",
            ),
        ]
        report = audit_repository("C:/repo")
        self.assertFalse(report["ok"])
        self.assertIsNone(report["worktrees"][0]["dirty"])
        self.assertIn("not a git repository", report["worktrees"][0]["inspection_error"])

    @patch("scripts.coordination.audit_worktrees.subprocess.run")
    def test_rejects_empty_worktree_inventory(self, run):
        run.return_value = subprocess.CompletedProcess(
            ["git", "worktree", "list", "--porcelain"], 0, stdout="", stderr=""
        )
        with self.assertRaisesRegex(ValueError, "empty worktree inventory"):
            audit_repository("C:/repo")
        run.assert_called_once()

    @patch("scripts.coordination.audit_worktrees.Path.is_dir", return_value=True)
    @patch("scripts.coordination.audit_worktrees.subprocess.run")
    def test_missing_head_marks_non_bare_worktree_incomplete(self, run, _is_dir):
        run.return_value = subprocess.CompletedProcess(
            ["git", "worktree", "list", "--porcelain"],
            0,
            stdout="worktree C:/repo\nbranch refs/heads/agent/bot/issue-13\n",
            stderr="",
        )
        report = audit_repository("C:/repo")
        self.assertFalse(report["ok"])
        self.assertIsNone(report["worktrees"][0]["dirty"])
        self.assertIn("missing HEAD", report["worktrees"][0]["inspection_error"])
        run.assert_called_once()

    @patch("scripts.coordination.audit_worktrees.Path.is_dir", return_value=True)
    @patch("scripts.coordination.audit_worktrees.subprocess.run")
    def test_missing_branch_or_detached_identity_marks_worktree_incomplete(
        self, run, _is_dir
    ):
        run.return_value = subprocess.CompletedProcess(
            ["git", "worktree", "list", "--porcelain"],
            0,
            stdout="worktree C:/repo\nHEAD abc123\n",
            stderr="",
        )
        report = audit_repository("C:/repo")
        self.assertFalse(report["ok"])
        self.assertIn(
            "missing branch or detached identity",
            report["worktrees"][0]["inspection_error"],
        )
        self.assertIsNone(report["worktrees"][0]["dirty"])
        run.assert_called_once()

    @patch("scripts.coordination.audit_worktrees.Path.is_dir", return_value=True)
    @patch("scripts.coordination.audit_worktrees.subprocess.run")
    def test_bare_worktree_is_not_checked_with_git_status(self, run, _is_dir):
        run.return_value = subprocess.CompletedProcess(
            ["git", "worktree", "list", "--porcelain"],
            0,
            stdout="worktree C:/bare\nbare\n",
            stderr="",
        )
        report = audit_repository("C:/repo")
        self.assertTrue(report["ok"])
        self.assertTrue(report["worktrees"][0]["bare"])
        self.assertIsNone(report["worktrees"][0]["dirty"])
        run.assert_called_once()

    @patch("scripts.coordination.audit_worktrees.Path.is_dir", return_value=True)
    @patch("scripts.coordination.audit_worktrees.subprocess.run")
    def test_status_timeout_marks_worktree_incomplete(self, run, _is_dir):
        run.side_effect = [
            subprocess.CompletedProcess(
                ["git", "worktree", "list", "--porcelain"],
                0,
                stdout="worktree C:/repo\nHEAD abc123\nbranch refs/heads/main\n",
                stderr="",
            ),
            subprocess.TimeoutExpired(
                ["git", "-C", "C:/repo", "status"],
                GIT_COMMAND_TIMEOUT_SECONDS,
                stderr=b"git status timed out",
            ),
        ]
        report = audit_repository("C:/repo")
        self.assertFalse(report["ok"])
        self.assertIn(
            "git status timed out", report["worktrees"][0]["inspection_error"]
        )
        self.assertEqual(
            run.call_args_list[1].kwargs["timeout"], GIT_COMMAND_TIMEOUT_SECONDS
        )

    @patch("scripts.coordination.audit_worktrees.subprocess.run")
    def test_initial_worktree_list_timeout_returns_exit_two(self, run):
        run.side_effect = subprocess.TimeoutExpired(
            ["git", "worktree", "list", "--porcelain"],
            GIT_COMMAND_TIMEOUT_SECONDS,
            stderr="git worktree list timed out",
        )
        errors = StringIO()
        with redirect_stderr(errors):
            exit_code = main(["--repo", "C:/repo"])
        self.assertEqual(exit_code, 2)
        self.assertIn("timed out", errors.getvalue())
        self.assertEqual(
            run.call_args.kwargs["timeout"], GIT_COMMAND_TIMEOUT_SECONDS
        )

    @patch("scripts.coordination.audit_worktrees.Path.is_dir", return_value=True)
    @patch("scripts.coordination.audit_worktrees.subprocess.run")
    def test_human_output_includes_locked_and_prunable_flags(self, run, _is_dir):
        run.side_effect = [
            subprocess.CompletedProcess(
                ["git", "worktree", "list", "--porcelain"],
                0,
                stdout=(
                    "worktree C:/repo\nHEAD abc123\n"
                    "branch refs/heads/agent/bot/issue-13\n"
                    "locked maintenance\nprunable stale\n"
                ),
                stderr="",
            ),
            subprocess.CompletedProcess(
                ["git", "-C", "C:/repo", "status", "--porcelain", "--untracked-files=normal"],
                0,
                stdout="",
                stderr="",
            ),
        ]
        output = StringIO()
        with redirect_stdout(output):
            exit_code = main(["--repo", "C:/repo"])
        self.assertEqual(exit_code, 0)
        self.assertIn("locked", output.getvalue())
        self.assertIn("prunable", output.getvalue())


if __name__ == "__main__":
    unittest.main()
