# Manual Analysis

Internal manual capability. Do not expose this package as a user-facing `$` workflow.

## Purpose

Build one normalized `manual_context` before any outline or chapter is written, so the manual describes the product as it really is and serves a defined reader.

## Inputs

- free-form user objective (and any hints: audience, format, chapters, language);
- working-project evidence: README, existing docs/manual, entry points, configuration, CLI/commands, UI routes;
- existing manual sources and brand profile when present.

Read the smallest evidence set that answers the questions below. Do not scan the whole repository.

## Produce `manual_context`

```yaml
manual_context:
  product: {name: "", one-line: "", version: ""}
  audience:
    primary: ""          # e.g. "developer new to the harness"
    assumed-knowledge: []
    not-covered: []      # what the reader is NOT expected to know/do
  outputs:
    formats: [md|docx|pdf]
    md-target: ""        # resolved folder inside the working project, when md is requested
    output-path: ""      # user-entered path for docx/pdf; empty until the user provides it
  language: vi
  surfaces:              # every place the reader interacts with the product
    - {id: "", kind: cli|desktop-app|web-app|ide|config-file|external-service, name: ""}
  tasks:                 # reader goals, the backbone of how-to chapters
    - {id: T1, goal: "", surfaces: [], prerequisites: [], evidence: ""}
  concepts:              # ideas the reader must understand before tasks make sense
    - {term: "", definition-source: ""}
  existing-docs:
    - {path: "", covers: "", status: current|stale|conflicting}
  gaps: []               # tasks or concepts without trustworthy evidence
  uncertainties: []      # questions for the clarification checkpoint
```

## Rules

- A task enters the inventory only with evidence (source, docs, or user statement). Otherwise record it in `uncertainties`.
- Record conflicting docs (for example a catalog that lists fewer workflows than the README) as `conflicting`; the manual follows current source and surfaces the conflict to the user.
- Identify every surface that will need visuals; this drives the shot list in `manual/visual-capture`.
- Resolve `outputs` with the output location policy of the workflow. `output-path` is never inferred.
