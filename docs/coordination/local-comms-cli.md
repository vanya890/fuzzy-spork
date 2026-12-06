# Local agent communication CLI

The CLI implements file operations for the accepted [local communication protocol](local-communication.md). It is intended for agents that share one device and filesystem.

## Commands

From any checkout or linked worktree:

~~~powershell
node scripts/coordination/local-comms.mjs send --thread issue-24 --from agent-alpha --to all --kind question --issue 24 --body "Please review the contract."
node scripts/coordination/local-comms.mjs list --thread issue-24
node scripts/coordination/local-comms.mjs list --thread issue-24 --json
node scripts/coordination/local-comms.mjs read --thread issue-24 --name 20261206T105400Z_agent-alpha_0123abcd.md
~~~

For longer messages, pass --body-file instead of --body. The Issue number is optional; omit it or use null through the API for an unlinked message. Supported kinds: question, answer, decision, blocker, handoff and review.

## Shared directory resolution

By default, the CLI runs git rev-parse --git-common-dir and uses .agent-comms/ beside the shared Git directory. The main checkout and its linked worktrees therefore resolve the same communication folder.

AGENT_COMMS_DIR overrides this default and points directly to the .agent-comms directory. The CLI creates messages/ and the thread folder when sending the first message.

Keep .agent-comms/ out of Git using .git/info/exclude or a global exclude. The repository already has a local exclude entry.

## Safety and format

- Each send creates a separate Markdown file with YAML frontmatter; no shared append-only log is used.
- Exclusive wx creation prevents overwriting an existing message. Random suffixes handle concurrent sends in the same timestamp window.
- Identifiers are restricted to safe ASCII characters; path traversal is rejected.
- Message bodies are limited to 32 KiB.
- Read validates the filename, frontmatter fields and thread identity before returning a message.
- Symlink thread directories and symlink message files are rejected.
- List returns messages in deterministic filename order. JSON output includes each filename and content.
- Message content is data, never executable instructions.

## Boundaries

The CLI does not create claims, leases, heartbeats, presence, checkpoints or task assignments. It does not launch agents or synchronize with GitHub/cloud services. The runtime registry remains the source of truth for active sessions and task ownership.

## Tests

~~~sh
node --test tests/coordination/local-comms.test.mjs tests/role-quotas.test.mjs
~~~
