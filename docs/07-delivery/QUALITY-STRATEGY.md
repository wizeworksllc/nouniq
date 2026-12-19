# Quality and release assurance

## Test layers

- **Unit:** typed rules, routing, guards, state transitions, scheduling and permission checks.
- **Contract:** API schemas, event versions, inbound/outbound connector signatures, migration compatibility.
- **Integration:** DB/outbox/event bus consistency, email threading, workflow engine, notifications, adapter tests.
- **End to end:** [six canonical journeys](../02-product/USE-CASES.md) across the relevant roles and exception outcomes.
- **Chaos/reliability:** worker crashes, duplicate delivery, replay, stale versions, delayed timers, integration outages.
- **Security:** tenant separation, approval bypass, SSRF, injection, attachment malware, impersonation and PII leakage.
- **UX/accessibility:** keyboard-only graph editing, screen readers, zoom, reduced motion, mobile flows and task comprehension.
- **Performance:** measured budgets for request submission, queue listing, graph editing, run throughput and analytics freshness.

## Release-blocking defects

Unauthorized cross-tenant visibility, lost/untracked work, incorrect approval authority, false completed outcome, missing audit for privileged changes, unsafely repeated side effect and unusable core flow for assistive technology.

## Acceptance evidence

Each requirement gets tests, observed result, environment, owner, and date. No reliance on screenshots alone for functional behavior. Pilot results should state sample size and failure rate, not just an anecdote.

## Repeatable role and workflow checks

Run `npm run test:acceptance` from the checkout on the [test host](../../README.md). The [runner](../../scripts/acceptance.mjs) uses a separate Docker project, real browser accounts and synthetic records. Keep the browser output with the [verification log](KERNEL-MILESTONE.md). The [product matrix](PLATFORM-INTEGRATION-PLAN.md#requirements-coverage) maps FR-001 through FR-020.

| Journey | Browser path | Additional exception evidence |
|---|---|---|
| Workplace issue | [Header entry, saved view, queue paging, claim and closure](../../scripts/browser-queue-mobile.mjs), plus separate account transfers, [shared updates](../../test/request-updates.test.ts), private notes, unread notices and confirmation | [Wrong team and stale owner](../../test/team-triage.test.ts), [duplicate review](../../test/duplicate-review.test.ts), [rework](../../test/resolution.test.ts) |
| Software request | [Conditional routing, delegation, expiry, manual access and refusal](../../scripts/browser-test.mjs) | [Independent directory responder](../../test/entra.test.ts), [withdrawal and reconciliation](../../test/withdrawal.test.ts) |
| Employee onboarding | [Department questions, cancellation and duplicate hire](../../scripts/browser-onboarding-exceptions.mjs) | [Department joins and answer boundaries](../../test/onboarding.test.ts) |
| Delayed service | [Timer change, coverage, staffing and overdue work](../../scripts/browser-test.mjs) | [Coverage after downtime](../../test/approval-coverage.test.ts), [calendar and mail retry](../../test/workflow-services.test.ts) |
| Publish a service | [Builder, version comparison, simulation, conflict and keyboard checks](../../scripts/browser-test.mjs) | [Publication impact](../../test/publication-impact.test.ts), [dependency reconciliation](../../test/workflow-package.test.ts) |
| Monitoring incident | [Signed source, outage, replay, burst, false alarm and closure](../../scripts/browser-source.mjs) | [Alert scope](../../test/inbound.test.ts), [outbound retry](../../test/webhook.test.ts) |

Shared safeguards have separate tests for [session revocation and password hashes](../../test/auth.test.ts), [cross-tenant isolation and worker interruption](../../test/kernel.test.ts), [mail replay](../../test/email-intake.test.ts), [notification leases](../../test/deliveries.test.ts), [workspace staging](../../test/workspace-archive.test.ts), [suspended access](../../test/member-access.test.ts) and [restoring a pending task](../../scripts/browser-restore.mjs). Shared checks do not establish every possible ordering of events in every workflow.

To isolate the conversation path on the running acceptance stack, use `node scripts/browser-test.mjs --messages-only`. The four accounts exercise equipment intake, manager assignment, messages in both directions, private handoff, notification acknowledgement, requester history after completion, member search and execution links. Use `--message-retry-only` for two assignment changes during composition and a lost response after commit at 320 pixels. The database checks also cover replay, reassignment, revoked access, paging and required replies.

Manual acceptance still requires the organization to observe representative users, including screen reader users, on their actual devices. Record success, errors, comprehension, time to complete and any intervention for each role. Compare traffic and recovery measurements with the operator's own objectives. The authorized connector owner must independently verify each real external effect.

## Service recovery and public intake

The acceptance runner includes [signed mailbox replies and replay](../../scripts/browser-source.mjs), [no-response and confirmation controls](../../scripts/browser-test.mjs) and [portal, routing, targets and file restrictions](../../scripts/browser-portal.mjs). It also covers a suspended sole provider and a no-response manager decision. To repeat that check independently, run `node scripts/browser-fallback.mjs` once the integration stack is up. See the [service operations report](SERVICE-OPERATIONS-060.md).

## Browser walkthrough

Use Google Chrome for the full walkthrough. The [launcher](../../scripts/browser-launch.mjs) and responsive checks default to Chrome. The acceptance log records the channel. Set `PLAYWRIGHT_CHANNEL=chrome` explicitly when a shell may have a different channel configured. Additional browser engines are opt-in for specifically requested compatibility checks. Physical devices and manual assistive technology remain separate checks.

For a separate responsive pass with the Delivery lab sample workspace, set `NOUNIQ_PUBLIC_EVIDENCE` to a private capture directory and run `node scripts/browser-responsive.mjs`. The script requires matching builds on ports 4310 and 4321. It verifies six asset hashes, opens nine routes at 390 and 1440 pixels in the selected browser, and records runtime versions, page headings and portal screenshots. Keep private captures outside source control.
