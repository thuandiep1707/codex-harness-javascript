---
name: frontend-planning
description: Analyze frontend requirements and create or reconcile the Jira work graph (harness $frontend-planning), then stop before any specialist execution. Use when the user wants planning/decomposition only.
---

# frontend-planning (Claude Code wrapper)

This is the Claude Code entry point for the harness workflow `$frontend-planning`. It contains no workflow logic of its own.

1. Read `.agents/skills/frontend-planning/SKILL.md` in full and execute it as the canonical workflow, as Main.
2. Apply the Claude Code runtime adapter in `CLAUDE.md` for subagent dispatch (`Agent` with the harness role as `subagent_type`), per-dispatch `model`/`effort`, child lifecycle, and tool mapping.
3. If the canonical workflow and `AGENTS.md` disagree with this wrapper, the canonical files win.

User request: $ARGUMENTS
