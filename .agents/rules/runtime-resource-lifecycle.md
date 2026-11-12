# Runtime Resource Lifecycle

Apply this rule to any internal agent that starts a long-lived runtime resource such as a development server, preview server, browser process, watcher, test service, background command, or other process that may outlive the immediate command turn.

## Ownership

A runtime resource is owned only when the agent has direct evidence that it created or launched that resource during the current child-agent execution.

Track ownership immediately when the resource starts. Do not wait until task completion.

For an owned process, record the strongest available runtime identity:

- command;
- working directory;
- PID;
- process-group/session identifier when available;
- parent PID and known descendants when available;
- actual bound port(s), including auto-redirected ports;
- ownership evidence tying the resource to the current child agent and its parent durable execution unit when one exists.

Emit a transient `.protocols/runtime-resource-event.yaml` acquire event as soon as a long-lived owned resource is created, and a release or cleanup-failed event when its lifecycle ends. Main maintains the cross-agent runtime ledger and consumes the cleanup evidence needed for workflow decisions.

Runtime resource events are transient coordination evidence. Do not persist them as workflow files in the product repository and do not use Jira as a live process registry.

## Cleanup contract

Resource cleanup is `finally` behavior. It applies on every exit path, including:

- completed;
- blocked;
- failed;
- interrupted;
- timeout;
- pause;
- cancel;
- revision-required.

The resource creator has first cleanup responsibility. Before returning its final report, the agent must:

1. gracefully stop each owned long-lived process when possible;
2. stop owned descendants/process group so child servers or watchers cannot remain alive;
3. escalate to forced termination only when graceful shutdown does not complete;
4. verify the owned PID/process tree is no longer running;
5. verify every known owned port is released;
6. record released and unresolved resources in `agent-report`.

Do not report `agent-ready-to-close: true` while an owned resource remains active or cleanup is unverified.

## Background tasks and logs

- Every background poll, wait loop or watcher has a timeout. Before the final report, list your own background tasks and stop any that are still running. A report returned while one of your background tasks still runs is not a completed cleanup.
- Start dev servers with stdout/stderr discarded unless a log is required. Applications may log credentials in development mode; never persist such logs. If a kept log, trace or screenshot may contain a secret, delete it after use and scan the evidence directory for the secret value without printing it.

## Shared resources

When several children need the same dev server (parallel gates), the handoff names one starter. The starter registers the server and reports it under `handed-over-to-main` instead of stopping it; the others attach read-only and never start, stop or restart it. Main stops the handed-over process tree after the last consumer finishes and verifies the port is released.

## Port safety

Never kill a process merely because it occupies a port.

Port occupancy is not ownership evidence. A port may belong to a developer-managed server or another workflow. Kill a process only when process identity/ancestry or equivalent evidence proves that the current child agent created or owns it.

If ownership is ambiguous, do not kill the process. Mark the resource unresolved and return cleanup evidence to Main.

When a framework automatically redirects from an occupied requested port to another port, track and clean the **actual bound port**, not the requested port.

## Parent fallback

Main owns child-agent lifecycle and the transient resource ledger across specialist executions.

If a specialist crashes, times out, is interrupted, or becomes unavailable before cleanup completes, Main becomes fallback cleanup supervisor and attempts cleanup only for resources with sufficient ownership evidence. Main also decides whether unresolved cleanup blocks workflow progress.

If safe cleanup cannot be completed or verified, report `runtime-cleanup-blocked`. Never hide an unresolved child process, process tree, or owned port leak behind a successful specialist result.
