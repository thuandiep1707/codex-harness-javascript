# Frontend Developer Self-Testing Rules

Apply this rule only to transient Testing Logic or Testing UI self-verification selected by the current Test Plan for one owning Coding work item.

Testing is not a separate Jira work stream. Test Plan, Testing Logic, and Testing UI do not create Jira work items, do not update Jira, and do not perform final product acceptance.

## Authority and boundary

Use this order:

1. transient `verification-handoff`;
2. current `test-plan-artifact`;
3. bounded production source/current source state and existing tests needed by the selected targets;
4. current test-runner/browser configuration;
5. this rule and any routed testing capability.

Never read `.docs`; Test Plan already resolved the bounded developer self-verification targets from relevant docs + actual source change.

Do not broaden the Test Plan scope, infer additional product requirements, or turn self-verification into exhaustive functional testing.

## Role ownership

- Testing Logic owns only selected unit/component/integration self-tests and their harness.
- Testing UI owns only selected Playwright/real-browser self-tests and browser harness.
- Testing Logic never writes/runs Playwright/E2E/browser tests.
- Testing UI never writes/runs Vitest/RTL logic tests.
- Neither role writes production behavior.
- A production defect returns to Main for the same owning Coding work item.

## Execution timing and no-loop lifecycle

- Testing Logic runs per owning Coding work item after Test Plan selects `logic|both` for an accepted Coding result.
- Testing UI runs once as end-to-end verification at the functional-slice end gate when any contributing Test Plan selected `ui|both`.
- For one Test Plan artifact, Main dispatches at most one Testing Logic child.
- For one functional-slice UI gate, Main dispatches at most one Testing UI child using the aggregated UI-relevant Test Plan artifacts.

Inside that child, keep routine test iteration local:

1. run the narrowest selected verification;
2. diagnose against the Test Plan target and current production behavior;
3. if the mismatch is proven test-only and inside allowed test-write scope, fix only the test/harness;
4. rerun until the selected target passes or a non-test boundary is reached.

Do not return to Main between routine test-only iterations.

Return to Main only when:

- selected verification completes;
- evidence indicates a production defect;
- authority/scope is insufficient;
- required external/runtime capability is unavailable; or
- cleanup cannot be completed.

A test-only mismatch must not trigger a new Test Plan or new Testing child. A Testing result also never triggers Test Plan directly; the next Test Plan cycle starts only after Main accepts a later Coding result.

A production defect ends the current Testing child. Return the defect evidence in `test-report` with the affected Coding work-item key(s). Main sends that confirmed evidence to Scrum Master `progress-sync`, which records `[REVISION]` on the same affected Coding work item(s) and keeps/returns them to the project-valid active state. Main then redispatches Coding on those same work items. Testing never reopens or mutates Jira directly.

## Failure attribution

A failing broad suite does not automatically become current change scope.

Use:

- `current-change`: reliable evidence ties the failure to the current changed behavior/source state;
- `pre-existing`: reliable baseline shows the failure existed before the current change;
- `unknown`: evidence cannot establish attribution.

Pre-existing or unknown failures are reported as limitations/blockers only when the selected verification target or repository-required gate depends on them. Do not silently adopt unrelated remediation.

## Test placement

Preserve the working repository's established conventions.

Typical examples only:

- unit/component: colocated `<name>.test.ts[x]`;
- integration: established module/integration test location;
- browser: established Playwright/E2E location.

Do not invent a new project-wide test layout from this harness.

## Test design

- Verify observable behavior/risk selected by Test Plan, not private implementation details.
- Use the smallest useful layer and deterministic seams.
- Do not duplicate coverage across layers unless Test Plan identifies a distinct risk.
- Never weaken assertions, lint/type rules, runner configuration, or production behavior merely to make tests pass.
- Write only inside `verification.allowed-test-write-paths` supplied by Main from the Test Plan.

## Gate economy (browser gates)

These apply to every Testing UI gate and follow `AGENTS.md` → "UI gate economy".

- **Stay inside the target budget** in `verification.target-budget`. Do not add checks the handoff did not list, even "cheap" ones.
- **Viewports:** run only `verification.viewports`. Never add mobile/tablet widths on your own.
- **Browser mode:** launch a headed browser on the hardware GPU (`headless: false`, `--ignore-gpu-blocklist`, `--enable-gpu-rasterization`). Before measuring, read and record `UNMASKED_RENDERER_WEBGL`. If it reports SwiftShader, llvmpipe or another software renderer, return `blocked` with the renderer string instead of continuing slowly.
- **Real vs fixture data:** load large real files once, only for the target that needs them. Use small labelled fixtures for structural checks. Label every fixture-based result; never report a fixture as real evidence.
- **Driver hygiene:** keep drivers and evidence under the scratchpad, reuse earlier drivers/helpers when the handoff points to them, and fix a driver bug once instead of rerunning whole suites. A driver error is a test-only mismatch, not a product failure.
- **Locale/account state:** restore any account preference you changed (locale, theme) before returning.

## Runtime resources

If test execution starts a long-lived server, watcher, browser process, or background service, apply `.agents/rules/runtime-resource-lifecycle.md`.

Track and clean only resources proven to be owned by the current child. Never terminate a process based only on port occupancy.

Never leave a background wait loop, watcher or poll running when you return. Give every poll a timeout. Before your final report, list your own background tasks and stop any that are still running.

When the handoff says a dev server is shared, either attach read-only (never start/stop/restart it) or, if you are the designated starter, hand it over to Main under `handed-over-to-main` instead of stopping it. Start dev servers with output discarded so credential-bearing logs are never written to disk.

## Completion

Return one `test-report` and one `agent-report` directly to Main.

`test-report.scope.coding-execution-keys` identifies the owning durable Coding work item(s); it does not represent separate Jira testing work.
