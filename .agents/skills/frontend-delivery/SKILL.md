---
name: frontend-delivery
description: Run the complete frontend delivery workflow from authoritative project docs and current source through analysis, Jira planning, specialist execution, testing, reconciliation, runtime cleanup, child-agent closure, and final acceptance. Use when the user wants the frontend work implemented end-to-end without stopping after planning unless a real approval/blocker gate is reached.
---

# Frontend Delivery Workflow

This is a user-facing workflow entry point. Main is the runtime Orchestrator; this workflow does not contain specialist implementation knowledge.

## Intent

Run continuously from the smallest valid workflow entry until acceptance, pause, or a real blocker. Do not stop merely because the Jira work graph was created.

## Entry resolution

Main resolves the current entry before dispatching children:

- `NEW`: no valid Jira workflow exists for the requested work.
- `RESUME`: valid Jira work state exists and relevant requirements are unchanged.
- `REPLAN`: relevant requirements or approved architecture changed materially.
- `PAUSE`: the user explicitly asks to stop/pause active work.
- `ACCEPTANCE`: required executable work is complete and final acceptance is due.

Natural-language pause intent such as `dừng lại`, `tạm dừng`, `để mai làm tiếp`, or equivalent must route to `PAUSE`.

## Main orchestration rule

Main owns workflow decisions and runtime transport:

- lifecycle and execution-intent resolution;
- dependency-ready work selection;
- specialist and internal-capability routing;
- native child-agent spawn/retry/interrupt/retire lifecycle (see AGENTS.md "Child-agent lifecycle");
- write-scope leases and source-diff verification;
- cross-agent runtime-resource cleanup supervision;
- specialist result reconciliation;
- compact transient workflow state.

Scrum Master owns Jira schema discovery, work-graph creation/reconciliation, Jira reads required by its assigned operation, and all authorized durable Jira mutations. Durable product specialists with their own execution unit (currently Design and Coding) may independently read only the exact Jira keys allowlisted in the current `issue-handoff`; Test Plan/Testing remain Jira-independent.

Every Scrum Master dispatch in this workflow must use the operation-specific runtime profile defined by the Main orchestration contract in `AGENTS.md`. Do not pin or infer an alternate model/effort inside this workflow.

## Continuous delivery

### NEW

1. Main dispatches Brain for bounded requirement analysis, authority readiness, and project-stack discovery.
2. Capture Brain `analysis-package`, retire Brain, and continue only when both `analysis-status: ready` and `authority.status: ready`.
3. Before Jira planning, verify frontend-workflow compatibility from Brain's evidence-backed project shape plus the requested scope:
   - `frontend`: compatible;
   - `backend`: incompatible with `$frontend-delivery`;
   - `fullstack`: compatible only when the requested scope includes a material frontend surface;
   - `unresolved`: do not guess; block until project/scope compatibility can be established from available evidence.
   Repository naming alone must not decide compatibility.
4. Main dispatches Scrum Master `planning` with execution intent `deliver` and the approved analysis.
5. Scrum Master discovers the current Jira project schema, maps semantic work roles to supported Jira work types/fields/workflow states, creates or reconciles the Jira work graph, and returns compact `jira-work-report`.
6. Main retires Scrum Master and selects dependency-ready execution units from confirmed Jira state.
7. Main routes the smallest allowed internal-capability set for each selected execution unit and composes bounded `issue-handoff` objects containing compact Jira identity, exact Jira read allowlists, and transient execution controls rather than copied Jira narrative context.
8. Before dispatching Coding, Main uses Scrum Master `progress-sync` when needed to transition the same Jira work item from its resolved todo/open state into the project-valid active/in-progress state.
9. Before writable specialist dispatch, Main captures the working-project source baseline, reserves exact allowed write scope, and prevents overlapping writable leases.
10. Main dispatches dependency-ready specialists within runtime/write-scope capacity. Before each Coding dispatch, Main selects the Coding runtime profile from the already-routed `issue-handoff.internal-capabilities` using the authoritative compute policy in `AGENTS.md`; do not inspect extra source or reinterpret task prose to choose the profile. Design/Coding resolve durable execution requirements only from the exact Jira keys allowlisted by their handoff and must not browse broader Jira state or mutate Jira. A retry is allowed only after proving the prior attempt had no spawn side effect.
11. For each returned durable-work specialist result, Main verifies assigned scope, context-version, required evidence, source diff, runtime cleanup, and that the child is no longer running before accepting it.
12. Each accepted Coding result triggers exactly one Test Plan cycle for that Coding change. Before dispatch, Main selects the Test Plan runtime profile using the authoritative structured-signal compute policy in `AGENTS.md`; do not broaden context or infer an alternate profile inside this workflow.
13. If Test Plan selects `logic|both`, Main dispatches exactly one Testing Logic child for that Coding work item. A Logic production defect is returned in `test-report`, persisted by Scrum Master as `[REVISION]` on the same work item, and Coding is redispatched there.
14. When Logic passes or is not required, Main dispatches Scrum Master `progress-sync` to persist the Coding `[RESULT]` and complete that work item. If Test Plan selected `ui|both`, the durable result also stores the bounded pending UI verification targets plus their owning Coding key.
15. Only after Scrum Master confirms Coding completion may Main treat that dependency as satisfied and continue dependency routing.
16. When all required durable work for a functional slice is complete, Main gathers any pending UI targets from those durable Coding results. If targets exist, Main dispatches exactly one Testing UI child for the functional-slice end-to-end gate. Apply `AGENTS.md` → "UI gate economy": trim targets to the requested behavior plus direct fix risks, use only the configured viewports, a headed hardware-GPU browser, labelled fixtures for structural checks, and one shared Main-owned dev server when slice gates run in parallel.
17. Testing UI returns one `test-report`. On pass, Main persists the functional-slice UI verification result through Scrum Master `progress-sync`. On a production defect, Main sends the affected Coding key(s) and evidence to Scrum Master, which records `[REVISION]` and returns those same Coding work items to active/in-progress before Main redispatches Coding.
18. Testing results and test-file changes never trigger Test Plan directly. Only a later accepted Coding result starts another Test Plan cycle.
19. A functional slice becomes acceptance-ready only after all required durable work is complete and its UI gate is passed or not required.
20. Main dispatches Brain for final acceptance and retires Brain after the acceptance report returns.
21. If Brain returns `blocked` or `revision-required`, keep the functional-slice boundary non-terminal and route only the affected scope through revalidation/replan/revision.
22. If Brain returns `accepted`, Main dispatches Scrum Master `finalize` with the current acceptance report.
23. Report workflow completion only after Scrum Master confirms the project-valid terminal/completed Jira transition and all child/runtime cleanup is resolved.

### RESUME

1. Resolve compact current Jira state; use Scrum Master `resume-sync` when fresh Jira state is required.
2. Verify Jira validity markers, authority readiness, and the project-knowledge baseline.
3. Run targeted Brain revalidation only when relevant authority/contract evidence is stale or changed.
4. Main selects the next dependency-ready execution unit from confirmed Jira state.
5. Continue specialist routing, reconciliation, and durable Jira synchronization through the same Main/Scrum Master boundaries as normal delivery.

A new chat or developer handoff is not a reason to rerun Brain or planning when durable context remains valid. An active Coding work item resumes from the latest durable Jira result/revision state. Test Plan runs after Main accepts a Coding result in the resumed session; a working-tree difference alone is not a Test Plan trigger.

### REPLAN

1. Brain revalidates only changed relevant requirements and authority for the affected scope.
2. Main invalidates only affected Test Plan/validation evidence.
3. Main dispatches Scrum Master `replan` with the approved revised analysis.
4. Scrum Master reconciles only the affected Jira graph delta.
5. Main resumes dependency routing from the confirmed revised work state.

### PAUSE

1. Main stops new specialist dispatch immediately.
2. Main collects available specialist evidence and cleans up and interrupts running execution where safely possible.
3. Main derives the proven continuation checkpoint from confirmed runtime/source/execution state.
4. Main dispatches Scrum Master `pause` with the checkpoint and only confirmed durable evidence.
5. Scrum Master persists required `[RESULT]`, workflow-state correction, and `[HANDOFF]` data and returns `jira-work-report`.
6. Main retires Scrum Master.
7. Report `paused` only after durable Jira persistence plus runtime/child cleanup are confirmed.

If Jira handoff persistence fails, return `pause-blocked`. If runtime or child cleanup remains unresolved, return `runtime-cleanup-blocked`.

## Execution resource lifecycle

A returned child-agent report is not the end of the child lifecycle.

Main keeps transient ownership of every spawned child until it is retired (`AGENTS.md` "Child-agent lifecycle"). On Codex CLI/app there is no close operation: a child whose turn ended is finished and frees its concurrency slot. Long-lived resources created by Coding/Testing or another specialist must be registered when created and released before the child is retired.

Do not intentionally leave child agents, dev/preview servers, watchers, browser processes, or known owned ports active after the workflow stage that created them.

If cleanup cannot be safely completed or verified, return `runtime-cleanup-blocked`.

## Approval and blocker gates

Interrupt continuous delivery only when progress requires authority that the workflow cannot infer safely, including:

- material requirement ambiguity;
- architecture or dependency adoption not already approved by project evidence;
- destructive or externally sensitive action requiring explicit approval;
- unresolved design choice where multiple valid outcomes require human selection;
- missing required external capability;
- scope change that exceeds the current approved Jira boundary;
- Jira schema/workflow ambiguity that Scrum Master cannot resolve safely;
- runtime cleanup that cannot be safely completed or verified.

Do not create artificial approval gates between Brain, Jira planning, Coding, Testing, or Acceptance when current evidence already authorizes continuation.

Not gates: defects found outside the requested change (record a one-line follow-up), Jira close decisions after Brain `accepted` (finalize directly), and residual follow-ups. A user-reported bug or repository chore that does not change approved behavior uses the `AGENTS.md` "Quick-fix lane", not this workflow.

## Progressive disclosure

Only this workflow is user-facing. Internal capabilities live outside `.agents/skills/` and are loaded only by the owning role when their trigger is satisfied. Do not expose or ask the user to invoke internal capabilities directly.

## Completion

Jira stores durable workflow state, not routine execution traces. Persist only scope/decision changes, real blockers/revisions, final specialist results, and pause handoffs; keep ordinary triage/retry/intermediate test counts transient.

Report `accepted` only after:

- Brain acceptance verifies authoritative product truth, approved Jira context/results, source changes, and validation evidence;
- Scrum Master confirms the project-valid terminal/completed transition for the accepted functional-slice boundary;
- no known child agent is still `running`, and every child is retired;
- owned runtime resources are released.

Green tests or completed execution units alone are not sufficient.
