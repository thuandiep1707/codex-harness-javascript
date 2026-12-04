---
name: user-manual
description: Create or update a branded end-user manual (harness $user-manual) as Markdown in the project and/or published .docx/.pdf at a user-entered path, with page templates, captured screenshots, and a review gate. Finalize only after user approval.
---

# user-manual (Claude Code wrapper)

This is the Claude Code entry point for the harness workflow `$user-manual`. It contains no workflow logic of its own.

1. Read `.agents/skills/user-manual/SKILL.md` in full and execute it as the canonical workflow, as Main.
2. Apply the Claude Code runtime adapter in `CLAUDE.md` for subagent dispatch (`Agent` with `subagent_type: manual`), per-dispatch `model`/`effort`, child lifecycle, and tool mapping.
3. If the canonical workflow and `AGENTS.md` disagree with this wrapper, the canonical files win.

User request: $ARGUMENTS
