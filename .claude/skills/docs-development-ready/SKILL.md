---
name: docs-development-ready
description: Create or complete the coordinated Product / Feature Requirement, Functional Specification, and UI / UX Specification package (harness $docs-development-ready), review it as one unit, and finalize only after user approval.
---

# docs-development-ready (Claude Code wrapper)

This is the Claude Code entry point for the harness workflow `$docs-development-ready`. It contains no workflow logic of its own.

1. Read `.agents/skills/docs-development-ready/SKILL.md` in full and execute it as the canonical workflow, as Main.
2. Apply the Claude Code runtime adapter in `CLAUDE.md` for subagent dispatch (`Agent` with the harness role as `subagent_type`), per-dispatch `model`/`effort`, child lifecycle, and tool mapping.
3. If the canonical workflow and `AGENTS.md` disagree with this wrapper, the canonical files win.

User request: $ARGUMENTS
