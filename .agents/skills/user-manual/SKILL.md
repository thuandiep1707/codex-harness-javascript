---
name: user-manual
description: Create or update an end-user manual (installation, usage, reference, troubleshooting) for a working project, with a per-project brand profile, consistent page templates, captured and annotated screenshots, and a published Word (.docx) and PDF deliverable. Finalize only after user approval.
---

# User Manual Workflow

This is a user-facing workflow for producing a **user manual**: a document that teaches a reader to install, operate, and troubleshoot a product. It is not a development specification; use `$docs-development-ready` for Product / Functional / UI-UX specifications.

## Goal

Produce one coordinated manual package in the output format(s) the user requests:

- **Markdown** (`md`): chapter files that live in the working project source;
- **Word / PDF** (`docx`, `pdf`): published documents built from Markdown sources with the project brand profile.

Every package has a brand profile, a manual configuration, and visual assets (captured screenshots, rendered diagrams, step sequences) redacted and annotated to the style guide.

## Output location policy

The output format decides where files go. There is no fixed manual folder.

| Requested output | Location | Rule |
| --- | --- | --- |
| `md` only | Inside the working project source | Explicit user target, then an existing manual in the project, then the project's documentation convention. Assets go next to the chapters. |
| `docx` and/or `pdf` | **A path the user enters** | Required before publishing; never guessed or defaulted. It must resolve **outside** the working project source tree (and outside the control repository). A path inside a repository is rejected and asked again. |
| `md` + `docx`/`pdf` | Both of the above | Markdown and assets stay in source; the build reads them and writes only the published files to the user's path. |

When `docx`/`pdf` is requested without `md`, the Markdown sources, assets, brand profile, and manual configuration needed to rebuild are kept under `<user-path>/source/`, never in the working project.

Ask for the output format and, for `docx`/`pdf`, the output path in the first `needs-clarification` checkpoint when the request does not state them.

## Execution

Main owns runtime transport and user interaction. Manual reasoning, authoring, capture, and publishing belong to one dedicated `manual` child agent.

1. Main resolves the working project and spawns one Manual Agent child with the free-form user objective and available project context.
2. Keep the same Manual Agent child alive across analysis, outline approval, authoring, capture, publishing, review, and finalization when the runtime permits it. Apply the reused-child context budget from `AGENTS.md`; rotate at a stage boundary.
3. The Manual Agent loads only its allowlisted `manual/*` capabilities. Main must not author chapters, capture screenshots, or build documents itself.
4. When the child returns `needs-clarification` or `outline-for-approval`, Main presents it to the user and relays the answer to the same child.
5. When the child returns `needs-capture-assist`, Main shows the user the shot list items that need a human action (signing in, approving a permission prompt, typing in a terminal) and relays completion back to the child. Main never approves permission prompts or enters credentials on the user's behalf.
6. When the child returns `ready-for-approval`, Main presents the built `.docx`/`.pdf` paths and the review summary without further changes.
7. After explicit user approval, Main relays approval so the child finalizes. When the child returns `finalized` or `blocked`, Main captures the result and applies the normal child close/verification and runtime-resource cleanup lifecycle.

Jira is not used by this workflow. Scrum Master and Brain are not dispatched.

## Stages and internal capabilities

| Stage | Capability | Output |
| --- | --- | --- |
| 1. Analysis | `manual/analysis` | `manual_context`: audience, product surfaces, task inventory, existing docs, gaps |
| 2. Outline | `manual/authoring` | chapter outline mapped to page templates → **user approval checkpoint** |
| 3. Brand and style | `manual/style` | resolved brand profile + style tokens (created from evidence when missing) |
| 4. Authoring | `manual/authoring` | Markdown chapters following page templates and content conventions |
| 5. Visual capture | `manual/visual-capture` | shot list, captured/annotated/redacted assets |
| 6. Publishing | `manual/publishing` | `.docx` and `.pdf` built from sources |
| 7. Review | `manual/review` | package-level quality gate |

Stages 4 and 5 may iterate per chapter. Later stages consume upstream outputs; do not publish before review inputs exist and do not author chapters before the outline is approved.

## Context resolution

- Accept free-form requests. Optional hints (output format, target folder or output path, audience, chapters, brand, language) are accelerators.
- Resolve locations with the output location policy above.
- Reuse existing manual sources and brand profile. Update only affected chapters; never rewrite unaffected content.
- Default language: Vietnamese prose with English technical terms kept verbatim, unless the project or user sets another language.

### Control-repository exception

A manual about **this harness itself** reads the control repository as its source of truth but never writes into it. Its Markdown sources, assets, brand profile, and `manual.json` live in a **temporary cache** outside every repository: the runtime's session scratch folder when one exists, otherwise a new folder under the OS temp directory. Tell the user the cache path. The cache may be deleted when the session ends; keep it only if the user asks. `docx`/`pdf` still go only to the user-entered output path.

## Boundaries

- Do not modify product implementation source, Jira, Git history, CI, or external systems.
- Do not install system software, fonts, or MCP servers without explicit user approval relayed by Main.
- Never capture, persist, or publish secrets, real customer data, real Jira keys of private projects, emails, or tokens. Prefer a demo project/data set; redact everything else (see `manual/visual-capture`).
- Runtime resources (dev servers, browsers, recorders) started for capture follow `.agents/rules/runtime-resource-lifecycle.md`.

## Return states

`needs-clarification` · `outline-for-approval` · `needs-capture-assist` · `ready-for-approval` · `finalized` · `blocked`

The structured result follows `.protocols/manual-package.yaml`.
