# Deferred agent runtime contract

**Status: not implemented and not required for game development.**

This document is retained as historical design material for a possible future agent launcher. It is not an operating requirement, API specification for a running service, or reason to delay gameplay work.

Do not implement an agent registry, coordinator lease, role scheduler, task store, workspace manager, heartbeat service, checkpoint pipeline or metrics dashboard unless a concrete, measured bottleneck in game delivery justifies it.

If such a tool is eventually needed, begin with the smallest automation that removes the observed bottleneck. It must not make manual ceremonies mandatory for ordinary code changes.

The active collaboration policy is the repository-root `AGENTS.md`.
