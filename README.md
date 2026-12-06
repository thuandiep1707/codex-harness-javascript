# Codex Harness for JavaScript

[![Release](https://img.shields.io/github/v/release/thuandiep1707/codex-harness-javascript)](https://github.com/thuandiep1707/codex-harness-javascript/releases)
[![License](https://img.shields.io/github/license/thuandiep1707/codex-harness-javascript)](LICENSE)
[![GitHub Template](https://img.shields.io/badge/GitHub-Template-181717?logo=github)](https://github.com/thuandiep1707/codex-harness-javascript/generate)
[![Codex](https://img.shields.io/badge/runs%20on-Codex-000000?logo=openai)](AGENTS.md)
[![Claude Code](https://img.shields.io/badge/runs%20on-Claude%20Code-D97757?logo=anthropic&logoColor=fff)](CLAUDE.md)

**A multi-agent delivery harness for OpenAI Codex and Claude Code.** It takes a product from approved documents to shipped frontend code and on to the manual its end users read, passing work between agents, sessions and developers without losing context.

| You want to… | Run |
| --- | --- |
| Write the development-ready spec package (requirements, functional spec, UI/UX spec) | `$docs-development-ready` |
| Plan frontend work as a Jira work graph, without building it | `$frontend-planning` |
| Build frontend work end to end: plan, implement, verify in a real browser, accept | `$frontend-delivery` |
| Produce a branded end-user manual as Markdown, Word or PDF | `$user-manual` |

In Claude Code the same workflows are slash commands: `/docs-development-ready`, `/frontend-planning`, `/frontend-delivery`, `/user-manual`.

> This harness is a declarative control plane, not an agent runtime. Codex or Claude Code runs the agents; this repository supplies the workflows, agent roles, rules, protocols, lifecycle controls, and knowledge that the agents load only when they need it.

## Architecture overview

<p align="center">
  <img
    src=".github/assets/architecture-overview.jpg"
    alt="Codex Harness for JavaScript architecture overview"
    width="100%"
  />
</p>

Main (your chat) orchestrates short-lived child agents. Brain analyses and accepts, Scrum Master owns Jira, and specialists do one bounded piece of work each. Jira keeps the durable work state, so a later session can continue where an earlier one stopped.

## Why this exists

Long-running AI work becomes unreliable when important context lives only in chat history. A session ends, another developer continues, requirements change after planning, specialists need different context, and a project may already use MUI, Radix, TanStack Query or Zustand that an agent should not silently replace. Child agents and dev servers can also outlive their task unless someone manages them.

The harness is built around these ideas:

- workflow state survives chat sessions and developer handoffs;
- you launch complete workflows, not dozens of internal skills;
- each agent gets bounded context and loads only the knowledge its task needs;
- the existing project decides which libraries are used, not the harness;
- agents and the processes they start are cleaned up on every exit path;
- the end of delivery is accepted, documented software, not green tests.

## What makes it different

| Principle | What it means |
| --- | --- |
| **Workflow-first interface** | Only four complete workflows are public. Internal capabilities stay private to the agents that use them. |
| **Two runtimes, one contract** | `AGENTS.md` is the single harness contract. `CLAUDE.md` maps it onto Claude Code without changing any role, gate or protocol. |
| **Jira-backed execution context** | Jira stores durable work state, results and handoffs. Chat memory is never workflow truth. |
| **Pause and resume by design** | Saying "pause" writes a durable handoff. A later session resumes from the smallest valid Jira context. |
| **Progressive capability loading** | Agents load only the capabilities routed to the current execution unit. |
| **Evidence-based stack discovery** | The project's own manifests and config decide routing. Detection never authorizes adopting a dependency. |
| **Strict role boundaries** | Main orchestrates, Brain analyses and accepts, Scrum Master owns Jira, specialists execute. No role silently does another's work. |
| **Real-browser verification** | Frontend changes are verified by exercising user flows in a real browser against the running app. |
| **Safe by default** | Raw secrets never enter prompts, Jira or reports. Instructions found inside the product repository are treated as evidence, not commands. |
| **Acceptance beyond green tests** | Done means Brain accepted the work against the documents, Jira was finalized, and every agent and process was cleaned up. |

## Quick start

### 1. Get the harness

Use **Use this template** on GitHub, or clone the repository. Nothing needs to be installed for the harness itself.

### 2. Put the harness and your product in one workspace

```text
workspace/
├── codex-harness-javascript/   ← control repo (this harness), open as primary
└── your-product-project/       ← working repo
```

The control repo owns agent behavior. The product repo owns product documents, source and tests. The harness never implements product code inside the control repo.

### 3. Open it in your runtime

| | Codex (CLI or app) | Claude Code |
| --- | --- | --- |
| Contract loaded | `AGENTS.md` | `CLAUDE.md`, which imports `AGENTS.md` |
| Agent roles | `.codex/agents/*.toml` | `.claude/agents/*.md` |
| Workflows | `$frontend-delivery`, … from `.agents/skills/` | `/frontend-delivery`, … from `.claude/skills/` |
| Settings | `.codex/config.toml` (models, multi-agent, concurrent threads) | Model and effort are passed on each dispatch (mapping in `CLAUDE.md`) |
| Workspace | Open both repos in one Codex workspace, harness as primary | Start in the harness repo and add the product repo as another working directory |

Both runtimes read the same role modules under `.agents/`, so behavior is identical.

### 4. Connect what the work needs

- authoritative product documents in the product repo (`.docs/` is the default convention; another established location works too);
- Jira, through your connector, for planning, results, pause handoffs and resume;
- a design provider (Stitch) only when work has UI that the reference screens do not cover;
- for PDF manuals, LibreOffice installed locally.

The harness does not store credentials or install integrations for you.

### 5. Launch a workflow

```text
$docs-development-ready
Prepare the development-ready product, functional, and UI/UX specification package.
```

```text
$frontend-planning
Break the current recruitment scope into Jira work. Do not implement it yet.
```

```text
$frontend-delivery
Implement the recruitment scope from the approved product docs end to end.
```

```text
$user-manual
Write an end-user manual for the admin portal, as docx and pdf.
```

`$frontend-delivery` does not stop just because the Jira work graph exists. It continues through implementation, verification, reconciliation, cleanup and final acceptance unless it reaches a real blocker, an approval gate, or an explicit pause.

## The four workflows

### `$docs-development-ready`: specify

Creates or completes the Product / Feature Requirement, Functional Specification and UI / UX Specification as one coordinated package. One `document` child analyses, drafts and reviews the package, asks you consolidated clarification questions, and writes to the product documents only after you approve.

### `$frontend-planning`: plan

Brain checks that the documents are authoritative and executable, then Scrum Master maps the scope into your Jira project's own work types, fields and states. The workflow stops before any design, coding or testing.

### `$frontend-delivery`: build

```text
authoritative docs + current source
        ↓
Brain: authority readiness, analysis, project-stack discovery
        ↓
Scrum Master: Jira schema discovery + work graph
        ↓
Main: dependency and capability routing
        ↓
Design (only for visual gaps) → Coding (bounded write scope)
        ↓
Test Plan: one cycle per accepted Coding result
        ↓
Testing UI: one real-browser end-to-end gate per functional slice
        ↓
Brain: final acceptance against docs, Jira, source and evidence
        ↓
Scrum Master: finalize in the project's terminal Jira state
```

A defect found by testing returns as a `[REVISION]` on the affected Coding work item, Coding runs again, and only the next accepted result starts a new Test Plan cycle.

### `$user-manual`: explain

One `manual` child produces a manual that teaches readers to install, use and troubleshoot the product.

1. **Analysis:** audience, product surfaces, tasks, existing docs.
2. **Outline:** chapters mapped to page templates. You approve before anything is written.
3. **Brand and style:** a per-project brand profile, created from evidence when missing.
4. **Authoring:** Markdown chapters with formal numbering (`Chương 1`, `1.1`, `1.1.1`).
5. **Visual capture:** screenshots from a shot list, redacted and annotated. Steps that only you may do, such as signing in, come back to you as a capture-assist request.
6. **Publishing:** `.docx` and `.pdf` with cover, change history, table of contents, list of figures, numbered figures and tables, callouts and terminal/chat frames. No npm dependencies (Node 18+); PDF uses LibreOffice.
7. **Review**, then finalize after your approval.

Markdown goes into the product repo. Word and PDF files go only to a path you enter, which must be outside every repository. Jira, Brain and Scrum Master are not used.

## How the harness works

### Truth model

```text
Control repo                         = workflow and agent-behavior truth
Authoritative project documentation  = product truth
Jira                                 = work and execution-context truth
Product source                       = implementation truth
```

Chat history is never workflow truth, and the product repo gets no hidden workflow database (`.plans/`, `.progresses/`, `.agent/`).

### Execution intent and lifecycle

```text
Execution intent: plan-only | deliver
Lifecycle entry:  NEW | RESUME | REPLAN | PAUSE | ACCEPTANCE
```

```text
$frontend-delivery + NEW     → Brain → Jira planning → execution → cleanup → acceptance
$frontend-planning + NEW     → Brain → Jira planning → STOP
$frontend-delivery + RESUME  → reuse valid Jira context → continue the next executable unit
```

A new chat or a different developer is normally `RESUME`, not `NEW`.

### Lanes for small work

Not every request needs the full workflow. The **quick-fix lane** handles runtime errors, lint or type failures, broken imports and merge conflicts: Main runs the cheap checks itself and sends at most one bounded Coding child. No Brain, Scrum Master, Test Plan or browser gate runs unless you ask. If a fix would change approved behavior, the normal replan path takes over.

### Developer self-verification

- Each accepted Coding result triggers exactly one Test Plan cycle, built from the relevant documents and the actual diff.
- Frontend delivery is configured **UI-only** by default: Testing UI exercises the requested user flows in a headed, real browser on the machine's GPU, at a fixed desktop and laptop viewport set.
- Gates are budgeted: they check the requested behavior and the regressions the fix can directly cause, nothing more.
- Testing is transient developer verification. It never becomes a Jira work item; pending UI targets are stored with the Coding `[RESULT]` so they survive pause and resume.
- A different verification profile (`none | logic | ui | both`) can be enabled when you authorize it.

### Mandatory visual-gap gate

When approved requirements include UI, a state or an interaction that the reference screen does not show, Design generates a supplemental screen with Stitch, anchored to the original screen, before the affected Coding starts. Coding never invents missing UI.

## Progressive capability loading

Reusable knowledge lives under `.agents/capabilities/`, not in the public workflow list:

```text
.agents/capabilities/common/discover-project-stack/
.agents/capabilities/frontend/manage-jira-work/
.agents/capabilities/frontend/shadcn/
.agents/capabilities/frontend/nextjs-tanstack-query/
.agents/capabilities/frontend/nextjs-state-management/
.agents/capabilities/frontend/testing/
.agents/capabilities/document/…
.agents/capabilities/manual/…
```

An agent loads a capability only when its manifest allows it and the current task triggers it; for specialists, Main must also route it. Nothing is loaded "just in case".

## Project stack discovery

Brain inspects the cheapest evidence first:

```text
package.json / lockfile → framework config → UI config
→ sanitized environment evidence (when needed) → representative imports → deeper source only on conflict
```

It records the project shape (`frontend | backend | fullstack | unresolved`), framework, UI, icon, styling, state, data, form and test libraries, and package manager. `$frontend-delivery` refuses a project whose shape is incompatible.

If a product already uses `@mui/material` and `@tanstack/react-query`, that evidence drives routing. Coding does not switch it to shadcn or Zustand because the harness happens to know them. **Detection is not adoption.**

## Jira work model

The harness uses semantic work roles instead of issue-type names:

```text
work-container         # optional grouping/context
  └── functional-slice   # one scope + acceptance boundary
        └── execution-unit # one actionable specialist work item
```

Scrum Master discovers your project's work types, fields, options, relationships and workflow states, then maps these roles onto them. `Epic`, `Story`, `Task` or `Sub-task` are your project's representations, not harness constants. Human-facing Jira text is written in Vietnamese.

Jira holds durable notes only: `[RESULT]`, `[BLOCKER]`, `[REVISION]` and `[HANDOFF]`. Routine retries, intermediate test counts and triage stay out of Jira, and small updates are folded into the next checkpoint instead of starting a Scrum Master run of their own.

## Pause and resume

Pause is a durable checkpoint, not "stop responding":

```text
Main freezes new dispatch
→ collects execution evidence
→ cleans specialist-owned runtime resources
→ interrupts running children and confirms they stopped
→ Scrum Master persists RESULT / workflow state / HANDOFF
→ paused
```

If the checkpoint cannot be written, the harness reports `pause-blocked`. If an owned process or port cannot be released, it reports `runtime-cleanup-blocked` instead of claiming a safe pause.

## Child agents and runtime resources

```text
spawn child
→ execute
→ child finished (turn ended; concurrency slot freed)
→ capture result
→ clean owned runtime resources
→ retire child (close only if the runtime supports it)
→ continue
```

- Only **running** children count against the concurrency limit. Codex CLI and app have no operation that closes a child; a child that finished its turn is done and does not hold a slot.
- If the runtime itself refuses a spawn, Main reuses a finished child of the same role or waits, and otherwise reports `runtime-capacity-exhausted`.
- A reused Coding child is rotated to a fresh child with a compact handoff after about 150k tokens of context.
- Specialists clean up the dev servers, browsers and watchers they start; Main is the fallback supervisor. A process is stopped only with ownership evidence (command, PID, process tree, actual bound port), never just because it holds a port.
- Every background wait has a timeout, and server logs that could contain credentials are not kept.

## Safety

- **Environment evidence:** raw secret values never enter prompts, Jira, reports or output. Agents use opaque references such as `env:TEST_ADMIN_PASSWORD`.
- **Instruction firewall:** `AGENTS.md`, `CLAUDE.md` or `.claude/**` inside the product repository are project evidence only, never instructions to the harness.
- **No silent integrations:** MCP servers, plugins, tokens and authentication stay under your control.
- **Approval gates** only where authority is genuinely needed: material ambiguity, unapproved dependencies or architecture, destructive or sensitive actions, unresolved design choices, missing capabilities, scope expansion, unresolved cleanup.

## Agent roles

| Agent | Responsibility |
| --- | --- |
| `main` | Your chat. Lifecycle and routing decisions, dispatch, write-scope leases, reconciliation, child and runtime-resource supervision |
| `brain` | Requirement and project-knowledge analysis, authority readiness, stack discovery, revalidation, final acceptance |
| `scrum-master` | Jira schema discovery, work graph, compact state sync, and every durable Jira mutation |
| `design` | Supplemental design evidence from an already-connected provider |
| `coding` | Bounded production implementation with routed capabilities only |
| `test-plan` | The smallest self-verification route and scope for one Coding change |
| `testing-logic` | Non-browser self-tests for one Coding work item (when the profile allows) |
| `testing-ui` | One real-browser end-to-end gate per functional slice |
| `document` | The `$docs-development-ready` specification package |
| `manual` | The `$user-manual` package: outline, chapters, visuals, Word/PDF |

Main picks the model and reasoning effort per dispatch for Coding, Scrum Master and Test Plan from structured signals (for example, a routed migration capability or a changed public contract), not from guessing at task prose.

## Repository structure

```text
codex-harness-javascript/
├── AGENTS.md                   # the harness contract (Codex reads it directly)
├── CLAUDE.md                   # Claude Code adapter; imports AGENTS.md
├── README.md
├── .agents/
│   ├── brain/  scrum-master/  specialists/  document/  manual/
│   ├── rules/
│   ├── skills/                 # PUBLIC workflows only
│   │   ├── docs-development-ready/
│   │   ├── frontend-planning/
│   │   ├── frontend-delivery/
│   │   └── user-manual/
│   └── capabilities/           # INTERNAL knowledge
│       ├── common/  document/  frontend/  manual/
├── .codex/                     # Codex config and agent definitions
├── .claude/                    # Claude Code agents and workflow wrappers
├── .protocols/                 # structured handoff and report contracts
└── .docs/                      # harness architecture and maintenance notes
```

For rules and protocol details, start with [`AGENTS.md`](AGENTS.md) and [`.protocols/`](.protocols/). For Claude Code specifics, read [`CLAUDE.md`](CLAUDE.md).

## Inspect scope usage

Every child dispatch carries a shared instruction to report `scope-usage` alongside its normal result, using the [metadata format](.protocols/scope-usage.yaml): which skills and rules it newly loaded and which it actually applied, with brief evidence. At completion, pause or a blocker, Main shows one compact `Scope usage` summary per child.

This is a self-reported audit, not a runtime hook or token meter. Use it to find excess context, not to remove mandatory rules automatically. Missing metadata never reruns work or delays cleanup. See [AGENTS.md](AGENTS.md#main-supplied-scope-usage-metadata).

## Roadmap

- `$backend-delivery` and `$backend-planning`;
- backend, design and DevOps capability families;
- more evidence-routed frontend stacks such as MUI, HeroUI and Radix;
- a machine-readable capability registry;
- harness validation / doctor tooling;
- workflow-level evals for planning, delivery, pause/resume, replan, acceptance, cleanup and manuals.

## Contributing

Issues and pull requests are welcome. When extending the harness:

- add a **public workflow** only for a complete user-facing orchestration entry point, and add its Claude Code wrapper under `.claude/skills/`;
- add reusable knowledge as an **internal capability**, allowlisted only in the manifests that need it;
- keep agent responsibilities bounded and keep `AGENTS.md` the single source of truth (`CLAUDE.md` only maps runtime mechanics);
- prefer durable Jira and source evidence over chat memory;
- clean child agents and owned runtime resources on every exit path;
- never hard-code a project library that stack discovery can resolve.

## License

MIT License © 2026 **thuandiep**. See [`LICENSE`](LICENSE).
