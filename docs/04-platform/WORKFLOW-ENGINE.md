# Workflow execution engine

## Contract

Execute published workflow graphs durably, coordinate humans and integrations, explain state transitions, and preserve security/auditability under retries and failures.

## Execution lifecycle

`Created → Ready → Running ↔ Waiting → (Completed | Rejected | Cancelled | Failed)`; `Paused` and `Recovering` are optional operations states. Business outcome and technical execution state are distinct fields.

## Invariants

1. Each execution pins a specific immutable workflow version and tenant scope.
2. Every step transition records an actor, cause, timestamp and correlation information.
3. Delivery is presumed *at least once* until stronger guarantees are proved; actions must support idempotency.
4. External side effects use deterministic idempotency keys, timeouts, retries and manual intervention after exhaustion.
5. Parallel branches have explicit join semantics: all, any, quorum or custom rule (only supported semantics accepted by validation).
6. Human tasks remain durable through deploy/restart; deadlines use explicit timezones and business calendars.
7. Subworkflows carry bounded depth, timeout, cancellation propagation and cycle checks.
8. Version changes do not silently rewrite active runs.
9. Rejected, failed and cancelled are visible outcomes, not falsely labeled success.
10. Sensitive payloads are minimized and encrypted according to classification.

## Fault handling

Distinguish transient network errors, permanent validation failure, denied authorization, deadline expiration and operator cancellation. Retries require exponential backoff plus jitter, capped attempts and observability. Failed steps enter a visible recovery queue; operators can inspect, retry safely, skip under privileged policy, or terminate with audited reason.

## Compensation

Not all actions can be rolled back (physical shipment, email, offboarded account). Define each action as reversible, compensatable, or irreversible; design explicit recovery activities instead of promising transactional rollback of all workflows.

## Example: software access

`submit → determine policy → [manager approval if necessary] → provision → verify → notify → outcome`; separate rejection, timeout and failed provision branches required.

## Testing

Deterministic engine unit tests, crash/restart at every transition, duplicate event injection, out-of-order events, concurrency, permission changes mid-run, missing handlers, long-duration timers and migration from prior deployments.
