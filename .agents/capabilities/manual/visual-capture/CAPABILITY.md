# Manual Visual Capture

Internal manual capability. Do not expose this package as a user-facing `$` workflow.

## Purpose

Produce every image in the manual from a reviewable **shot list**, with one method per kind of step, so visuals are consistent, safe to publish, and can be reproduced when the product changes.

## Shot list

Write one entry per image (protocol: `.protocols/manual-shot-list.yaml`) while authoring the chapter. An image without a shot-list entry does not go into the manual.

## Choose the method by step kind

| Step kind | Method | Output |
| --- | --- | --- |
| Typing a command and reading the agent's reply (CLI, chat) | **Transcript frame**: a fenced block ```` ```terminal title="Codex" ```` or ```` ```chat title="Claude Code" ```` holding a real, redacted transcript; the publisher renders it as a dark window. A transcript not taken from a real run is captioned "Ví dụ minh họa" in the line above it | Text in the document (searchable, editable); no image |
| Web application UI | **Browser capture**: Playwright or the runtime's browser, fixed viewport 1440×900, demo account | PNG |
| Desktop app or terminal UI (Codex app, Claude desktop, IDE, permission dialogs, connector setup) | **Desktop capture** through computer use; the user performs actions the agent may not (see below) | PNG |
| Long flow (delivery, pause/resume) | **Step sequence**: 3–5 numbered stills; for CLI, a scripted VHS `.tape` exporting frames | PNG ①②③ |
| Architecture, flow, data model | **Diagram**: Mermaid source rendered with role colors from the brand profile (`npx -y @mermaid-js/mermaid-cli` when the user approved it), 2× scale | PNG + `.mmd` source |

Published documents (`.docx`, `.pdf`) cannot play animation. Never put a GIF in them; use a step sequence.

## What the agent may and may not do during capture

- May: take screenshots, drive web pages in its own browser, click in apps the user granted, run demo commands.
- May not: type passwords or tokens, sign in on the user's behalf, approve permission or OAuth prompts, operate production data. Terminals and IDEs are often click-only for computer use.
- For anything in the second list, return `needs-capture-assist` with the shot ids and exact instructions ("Mở Codex, gõ `$frontend-planning …`, chờ đến khi bảng Jira hiện ra rồi báo lại"). Capture after the user confirms.

## Demo environment

Prefer a dedicated demo: a demo product repository, a demo Jira project with fake data, demo accounts. Record the demo identity (names only, no secrets) in the shot list. Without one, every frame needs full redaction review.

## Post-processing (every image)

1. **Crop** to the area the step is about plus enough context to find it. Target width 1440 px source, placed at ≤ 16 cm.
2. **Redact** with solid boxes (no blur): tokens, keys, emails, personal names, real Jira keys and URLs of private projects, file paths with user names, IP addresses. Check the image again after redaction.
3. **Annotate** with the brand `primaryStrong` color: rounded rectangle around the target, numbered badges ①②③ matching the step numbers. No arrows across the whole image, no free-hand marks.
4. **Name** `assets/<NN-chapter-slug>/<NN>-<short-description>.png`, lowercase, hyphenated.
5. **Describe**: alt text (what is shown) and caption (why it matters) in the chapter.

Never save an unredacted capture inside the working project or the output path. Keep raw captures only in a temporary scratch location and delete them after post-processing.

## Runtime resources

Dev servers, browsers, and recorders started for capture are owned runtime resources: register, stop, and verify them per `.agents/rules/runtime-resource-lifecycle.md` before returning.
