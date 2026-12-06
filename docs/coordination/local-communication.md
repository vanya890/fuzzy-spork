# Optional local agent communication

This file is optional guidance, not a required protocol.

Use the simplest available way to coordinate agents. A short direct message is enough to agree on file ownership, a shared interface, a handoff or a real blocker.

Do not create a local message store, presence files, heartbeat records, checkpoints or handoff archives just to comply with this document. Do not write progress updates that do not change what another agent should do.

When a durable decision matters, update the relevant source file or a concise Issue. When code is ready, let the diff and test results speak for themselves.

The root `AGENTS.md` takes precedence over any older process document.
