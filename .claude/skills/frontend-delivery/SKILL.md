---
name: frontend-delivery
description: Run the complete frontend delivery workflow (harness $frontend-delivery) from authoritative project docs and current source through analysis, Jira planning, specialist execution, UI verification, cleanup, and final acceptance. Use when the user wants frontend work implemented end-to-end, or resumes/pauses/replans such work.
---

# frontend-delivery (Claude Code wrapper)

This is the Claude Code entry point for the harness workflow `$frontend-delivery`. It contains no workflow logic of its own.

1. Read `.agents/skills/frontend-delivery/SKILL.md` in full and execute it as the canonical workflow, as Main.
2. Apply the Claude Code runtime adapter in `CLAUDE.md` for subagent dispatch (`Agent` with the harness role as `subagent_type`), per-dispatch `model`/`effort`, child lifecycle, and tool mapping.
3. If the canonical workflow and `AGENTS.md` disagree with this wrapper, the canonical files win.

User request: $ARGUMENTS
