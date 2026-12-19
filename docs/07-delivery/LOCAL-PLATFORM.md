# Browser evaluation on Docker Desktop

The current build and its acceptance results are recorded in the [verification log](KERNEL-MILESTONE.md#december-12-2026--request-conversations-and-workflow-controls). The walkthrough below describes the original four-role milestone.

**Environment** Docker Desktop, PostgreSQL 18, Node 24, Better Auth and React. The application runs at localhost for independent testing across all four roles. Follow the [walkthrough](../../README.md) for a solo handoff or four-account evaluation.

| Experience | What to exercise | Expected evidence |
|---|---|---|
| Administrator | Create a workspace, invite people, assemble a workflow, preview a decline, save and publish. Reopen a draft, reuse a prior version, and publish again. | Each publication is immutable. Editing in a stale tab produces a conflict. Validation blocks publication if required settings or assignees are missing. |
| Requester | Find a service, submit a request, follow its progress and outcome. | The request pins the version chosen. Another requester has a separate request list. |
| Provider | Open the assigned queue and complete the task. | Only the assigned provider can complete it. The worker resumes after completion. |
| Manager | Identify waiting work, approve one request and decline another. | The decision records the manager, step and outcome. A declined request never advances to fulfillment. |
| Administrator | Inspect the ordered history after each decision. | Events identify the selected workflow version, actor, transition and timestamp. |

A workspace creator has the four human roles only in the new workspace. A joining account receives the invitation's role. The database locks redemption, stores a digest of the invite, enforces expiry and records who issued and redeemed it. The local worker discovers registered workspaces with its worker membership. Each transition keeps its normal tenant and transaction boundary. The database project uses numbered migrations to preserve existing waiting runs and published versions.

## Test coverage

The [workspace tests](../../test/workspaces.test.ts) exercise duplicate workspace creation, concurrent invite redemption, expiration, authorization revocation during an approval, conflicting decisions and terminal rejection. The earlier suites exercise login, publication, cross-tenant access, duplicates and interrupted transactions. The [browser test](../../scripts/browser-test.mjs) uses four independent Edge sessions with real passwords generated in memory. It covers successful and declined paths, publication and restoration, role-restricted views, mobile layout and automated accessibility checks.

## Observed results

The service-intake milestone passed 26 automated tests, including an upgrade of a waiting pre-intake task. The four-account browser walkthrough covered edited forms, both approval outcomes, follow-up and reply, transfer between providers, service counts, requester history, version restoration and a template draft. The mobile and light/dark accessibility checks passed.

The earlier December 11 local verification passed 17 automated tests, a four-account browser walkthrough including version restoration, and accessibility scans of five page states. A PostgreSQL dump restored into a separate database with matching counts for runs, events, workspaces, versions and account records. These are automated results. Moderated usability and assistive-technology testing remain open.

## Service intake and fulfillment

Five editable service templates cover issue reporting, software, equipment, onboarding and facilities repair. A template creates a draft and has no effect until published. A software approval requires an explicitly selected manager. The requester and approver must be different accounts. The onboarding template uses sequential tasks.

The start step can hold up to 12 required or optional text questions. Each answer accepts up to 1,000 characters. The kernel verifies answers against the selected publication and stores the labels and normalized answers with the run. The same start key and equivalent answers return the existing run. Existing versions without questions still accept one-click submissions. Requesters can inspect their own answers and a filtered timeline. Current providers and assigned approvers receive the context for their work. Workflow audit events omit question and answer content.

A provider can ask one outstanding follow-up question per task. The requester can answer it from **Requests**. Completion waits for that answer. Reassignment preserves the conversation, records the manager and reason, and transfers completion authority to the new provider. Task revision checks protect against simultaneous or stale transfers. Approval delegation and department-wide reassignment policies are outside this local increment.

The manager report groups real runs by service and distinguishes open, completed and declined outcomes. The migrations add empty answer arrays and an initial assignment revision to older runs and tasks.

## Attachments, email delivery and escalation

Local verification covered 30 automated tests, a four-account browser walkthrough, light/dark accessibility scans and mobile layout. The walkthrough checked the uploaded bytes, loss of the former approver’s download access and a real one-minute escalation with captured manager email. A separate SMTP outage drill blocked after three attempts and recovered on attempt four. Two accepted sends with the same Message-ID produced one captured message. Disabling workspace email suppressed the next request notification.

Requesters may supply five files per request, each up to 2 MiB. The kernel checks size, format and extension for UTF-8 text, PDF, PNG and JPEG. Bytes are stored transactionally with tenant and run in PostgreSQL. An intake retry must match the original files and answers. Later uploads share the same quota. Requesters retain historical download access. Providers and approvers get file access only while assigned to the current open task. Downloads use a forced attachment response. Audit history records the file ID. Format checks do not scan documents for malware.

Provider tasks and approvals accept an optional elapsed or weekday deadline. The published policy computes a UTC instant when the task opens, using an explicit time zone for business hours. A worker locks each overdue open task, records one escalation, and queues email for the workspace's current managers. Reassignment retains the deadline and the run stays on its pinned version. An open escalation appears in Operations; completion removes it from that queue. Older publication versions retain their original deadline behavior.

Workflow changes and notification rows share a transaction. SMTP delivery happens after commit. The worker checks the recipient's role, current assignment and email preference before sending to the Better Auth account address. Messages contain a short event description, service name and authenticated workspace link. Question bodies, files and download capabilities stay in the application. The local Mailpit inbox persists in a separate Docker volume and is a developer-wide capture surface. Group access to that inbox is distinct from workspace permissions.

A failed send or expired lease is retried up to three times per cycle. A designer can retry blocked mail in the studio. Retries keep the same Message-ID. Mailpit is configured to discard duplicates. Back up PostgreSQL for request files and outbox state, and the Mailpit volume when retained captured messages are needed. See the [local workflow service tests](../../test/workflow-services.test.ts).

## Supported workflow scope

Steps execute in sequence. An approval can continue or end the run with a configured decline outcome. Automated steps persist a value inside the workflow transaction. Service catalog entries are the latest published definitions. Requesters see their own progress and business outcomes. Managers see workspace-level waiting work and decisions. The studio exposes the last 50 runs for inspection.

**Issue receipt** adds a durable outbound action. The workflow transaction creates a tenant-scoped outbox entry and pauses at the node. The worker claims the entry under a ten-second lease, commits, and calls the private receiver with the same delivery key across attempts. A confirmed receipt and the next workflow cursor commit together. A stale worker cannot overwrite a newer claim. Three unsuccessful attempts, including expired leases, or a permanent error require administrator recovery. Manual retry preserves the delivery key, total attempt count and actor history. Duplicate suppression depends on the receiver honoring that key.

The [delivery tests](../../test/deliveries.test.ts) use an independent HTTP receiver and persistent ledger to check replay, bounded retries, stale responses, tenant isolation and recovery. The local receiver uses its own Docker volume. Back up that ledger alongside the workflow database when retaining this development environment.

Parallel branches, third-party connector configuration and inbound email intake remain later increments. The editor supports drag reordering and equivalent structured controls. Preview shows the configured path without executing any delivery.
