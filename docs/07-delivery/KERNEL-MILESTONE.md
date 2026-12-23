# NounIQ implementation and verification log

The [December 17 platform review](PLATFORM-REVIEW-2026-12-17.md) assesses all twenty product requirements and six acceptance journeys against the [earlier integration plan](PLATFORM-INTEGRATION-PLAN.md). The dated entries below record successive builds.

## First kernel milestone · Publish and execute a human handoff

The [local platform evaluation](LOCAL-PLATFORM.md) records the subsequent browser milestone. Workspace provisioning, requester submission, provider completion, manager approvals and administrator editing/history can now be tested from localhost.

**Verified locally on 2026-12-11.** This increment exercises a linear part of E01–E04 and E06. The broader Phase 1 and PRD release criteria remain open. The owner-directed local stack is TypeScript, PostgreSQL and a database-backed worker. See the [architecture decision record](../00-governance/ADR-001-WORKFLOW-KERNEL.md).

## Acceptance and evidence

| Dependency | Acceptance criterion | Observed evidence |
|---|---|---|
| E01 membership and tenant scope | Current role and assignment govern commands. Tenant A cannot inspect or complete tenant B's work. | Two tenants with overlapping actor IDs, revoked membership, wrong provider, raw RLS reads/writes and runtime privileges checked in integration tests. The kernel test fixture supplies synthetic account IDs directly. Interactive browser tests use accounts and server-validated sessions from Better Auth. |
| E03 after E01 | Create and edit a draft, validate it, publish a revision. Only eligible owners and connected supported graphs can publish. Running executions keep their snapshot. | Tests cover stale writes, invalid graph and assignee, immutable publications, a v1 handoff in flight with a concurrent v2 fully automated workflow. |
| E02 alongside E03 | Record tenant, version, run correlation, node, actor, authority, cause and time with each committed transition. | Privilege checks and ordered history assertions. Aborted transitions leave no task or success event. |
| E04 after E02/E03 | Start a published version idempotently. A worker advances a database action and persists its result. | Simultaneous starts return one run. Condition-free automated steps set a per-run fact. A reused start key with different input is rejected. |
| E06 after E04 | Open one assigned task, wait durably, accept one authorized completion, resume, reach the configured outcome and inspect its history. | The handoff demo exercises all ten kickoff steps. Integration tests race workers and completions, confirm the business outcome, and inspect six ordered events. |
| Recovery gate | Interrupt a transition, recover at its previous cursor, and replace the worker across a human wait. | One test terminates a PostgreSQL session between task insertion and event persistence. Another stops the worker process, completes the task offline and starts a replacement worker. |

The [unit suite](../../test/definition.test.ts) has eight cases. The [integration suite](../../test/kernel.test.ts) has five. All 13 passed with PostgreSQL 18 and Node 24 in Docker Desktop. Strict TypeScript checking passed during the build. The recovery exercise first exposed an unhandled client error on connection loss. The command boundary now discards that connection and preserves the original command failure.

## Scope of the result

The fixture verifies physical receipt through a human task. The automated action writes a small value on the run. The graph format accepts start, setValue, humanTask and end, connected in one bounded path. This is a first implementation format. Publishing the richer illustrative draft-0 example requires branch and exception semantics first. No customer data or external service is involved.

The local worker polls one provisioned tenant. Current authority is checked at command entry. Service credentials, team policy, audit of denied operations and sensitive reads, immutable archival, automated schema upgrades, a production scheduler and customer identity federation remain open. Unknown database errors fail the worker and leave work eligible for recovery. External effects require a separate delivery/reconciliation mechanism. Database-local replay evidence gives no exactly-once guarantee for remote systems.

## Requester intake recovery on localhost

The Requests form saves unfinished answers and attachments in PostgreSQL, scoped to the account and workspace. A draft pins the publication when the requester opens a form. Autosave uses revision checks and stable change IDs. Submission starts the workflow, copies attachments and removes the draft in one transaction. A repeated submission returns the recorded run, including after the first acknowledgement was lost. A discarded draft deletes its stored attachments. A service that becomes unavailable to the requester cannot be submitted from a saved draft.

The [draft integration tests](../../test/intake-drafts.test.ts) exercise replay, concurrent submission, failed file validation, access isolation, republication and discard. The [browser walkthrough](../../scripts/browser-test.mjs) covers refresh with answers and a file, closing and resuming, and completing the original handoff. Only acknowledged saves survive closing the browser. Draft expiration and offline editing remain open.

Local verification passed all 35 automated tests and the four-account browser walkthrough, including a dropped save acknowledgement, a stale second tab and automated accessibility scans of the restored form.

### Review before submitting an intake draft

The editor waits for pending saves and validates required answers before opening the review. The review reloads the saved draft and shows the answers, service version and file list. Its URL identifies the draft revision, so refresh and final submission can detect edits from another tab. The requester can download a file from that revision through an authenticated endpoint scoped to their account and workspace. Returning to editing reads the latest saved draft. The existing submit command checks the revision, eligibility and required fields again under its transaction lock. This change uses the existing draft tables.

## Requester catalog discovery on localhost

Designers can publish a service description and up to ten example phrases on the start step. These settings travel with the existing immutable workflow version. The requester catalog projects the latest publication in the current workspace and omits services whose approval is assigned to the requester. The start command independently enforces the same approval rule. Searching runs in the browser and creates no workflow or query history. The matcher uses normalized titles, words, descriptions and configured phrases. Each match remains a choice for the requester.

The [ranking tests](../../test/catalog.test.ts), [publication and role tests](../../test/intake.test.ts) and [four-account browser walkthrough](../../scripts/browser-test.mjs) cover ambiguous matches, draft visibility, self-approval, existing definitions and the search-to-intake path. Department eligibility and a human triage queue remain open.

## Local delivery, attachment and deadline milestone

The current localhost kernel supports atomic intake files, scoped downloads, calendar-based task deadlines and a transactional email queue. See the [local platform evaluation](LOCAL-PLATFORM.md) and [executable checks](../../test/workflow-services.test.ts).

## Subsequent localhost delivery

The requester dashboard combines service search, saved drafts and request progress. Providers select an assignment in **My work** to act on its current step. The application Home shows weekly completions, active work, resolution time and daily activity from workspace events. It opens the service catalog, specific assignments and published workflows. Templates remain in Workflows. Assets and Places group published equipment and facilities services by catalog text. Home and manager dashboards offer 7, 14, 30 and 90 UTC calendar days including today. Service mix counts submissions in that window. Resolution history, step performance and team throughput use the same cutoff for their respective events. Open work remains a current snapshot, and weekly completions start on Monday UTC. The reporting queries scope each result to the signed-in member’s workspace.

Published service intake, templates, requester progress, follow-up questions, provider reassignment and manager reporting now build on the original kernel. See the [local platform evaluation](LOCAL-PLATFORM.md) for current behavior and verification. The following list records the original milestone sequence.

## Next executable increment

1. **E01 localhost authentication.** Better Auth sign-up, sign-in, session revocation, and the provider queue/completion endpoints are implemented. The [authentication test](../../test/auth.test.ts) covers salted credential storage, session identity, tenant membership and task assignment. The next local increment is authenticated workflow start and permitted history inspection. See [ADR-002](../00-governance/ADR-002-LOCAL-AUTH.md).
2. **E02/E04 recovery for external effects.** Agree on supported delivery guarantees and operational limits. Add a transactional outbox, deterministic effect key, bounded retries and visible manual recovery. Prove that an interrupted acknowledgment cannot cause false success or a repeated remote effect on an idempotent test adapter.
3. **E03/E06 approvals and branches.** Ratify the portable graph and explicit success, rejection and failure edges. Run the software-access scenario through all three outcomes, with current approver authority checked on completion.
4. **E05/E07/E08/E09 role surfaces.** Connect service intake, provider assignment, manager approval and administrator publishing to that same run history. Test keyboard/list editing and compare each role's next action against the underlying state. The WizeLens adapter stays in the expansion phase.

## Compare workflow versions on localhost

In the builder, open **Published versions** and choose **Compare version**. The default target is the current draft, including unsaved edits. A second publication can also serve as the comparison target. Steps are matched by identity and ordered by the published path. The comparison shows added and removed steps, reordered steps, and changes to their settings. Restoring a publication fills the editor. Saving and publishing remain separate actions.

Coverage includes ordering by edges, intake changes, assignments, deadlines, moving steps, unsaved outcomes and comparing two historical publications. See the [comparison tests](../../test/version-comparison.test.ts) and the [local browser walkthrough](../../scripts/browser-test.mjs).

## Test a draft before publishing

In the builder, choose **Test run**, enter sample answers and select **Start simulation**. The simulation validates intake using the published form rules. It follows the current draft in execution order and shows who owns each human step. An approval can continue or end with the configured decline outcome. A simulated missed deadline records escalation and keeps the task assigned. The recovery-drill receipt pauses for a simulated retry. The trace lists the steps reached and the recorded values.

The browser keeps each test in memory. Restart reuses the sample input and clears decisions and recorded values. Editing the graph closes the test. Live worker timing, email delivery and HTTP receipt delivery are exercised by the existing integration tests. The [simulation tests](../../test/simulation.test.ts) cover branching and recovery, and the [browser walkthrough](../../scripts/browser-test.mjs) checks both approval paths and the absence of workflow writes.

## Review publication impact

After saving a workflow draft, choose **Review impact** in the builder. The review shows which published version the draft would replace, the number of current requesters gaining or losing service access, and open runs grouped by their pinned version. First publication compares against an empty catalog entry. Counts cover the selected workflow in the current workspace at the time of the review. Refresh to account for changes in membership or work. Editing the draft closes the review.

The review uses the same revision, graph and assignment checks as publication. Designers can inspect aggregate counts before using the existing Publish action. See the [kernel checks](../../test/publication-impact.test.ts) and the [four-account browser walkthrough](../../scripts/browser-test.mjs).

## Recover from conflicting workflow drafts

When another editor saves the same workflow, a stale save or publication opens a comparison between the saved revision and the steps in this tab. A stale impact review also links to that comparison. Designers can refresh the saved side, load the displayed revision, or keep their edits as a separately named workflow at draft revision 1. Copies require a unique name and a separate publication decision. Local edits stay in memory until saved or discarded.

The [browser walkthrough](../../scripts/browser-test.mjs) uses two editor tabs to exercise concurrent saves, stale publication, impact review, a canceled replacement and duplicate names. It reads back both drafts to check their revisions, contents and publication state.

## Find and fix workflow validation issues

**Validate** lists affected steps in execution order and marks them on the canvas. Selecting a step in the list moves keyboard focus to its inspector and shows the setting to fix. The list updates as the designer edits, including when a second setting needs attention on the same step. The checker uses the graph parser and the loaded workspace role assignments. Publication checks current assignments again on the server.

Preview, test run and publication open the same list when a required setting is missing. Designers can still save incomplete drafts. The [browser walkthrough](../../scripts/browser-test.mjs) exercises multiple invalid steps, keyboard navigation, updates after correction, saving an unfinished workflow, and blocking its publication.

## Autosave workflow edits

Choose the workflow name and use **Save draft** to create its first revision. After that, the builder saves changes to PostgreSQL after a 1.5-second pause in editing. The toolbar shows pending changes, a save in progress and the acknowledged revision. Designers can also save immediately. Saving a draft leaves publication as a separate action.

Edits made during a save are queued for the next revision. A failed save leaves the changes in the tab and pauses automatic retries until another edit or a manual save. A revision conflict opens the comparison panel. If the server saved the change but its reply was lost, retrying lets the designer compare and load the acknowledged revision. Confirming departure before the autosave starts discards the pending change. The [browser walkthrough](../../scripts/browser-test.mjs) checks these paths and reopens a saved draft after refresh.

## Insert steps on the workflow canvas

Use the plus between two steps to insert human work or an action at that position. Keyboard users can open the plus with Enter, tab to a step type, and press Enter to configure it. Escape closes the choices and returns focus to the plus. The library adds steps immediately before the outcome. Both insertion paths use the same draft, validation, and autosave behavior.

The canvas scrolls independently on long workflows. Zoom ranges from 75% to 150%, and selecting the percentage resets it to 100%. Zoom changes only the current view. The [browser walkthrough](../../scripts/browser-test.mjs) checks insertion, drag and keyboard reordering, published connections, mobile zoom, and accessibility in both themes.

## Navigate long workflow drafts

Open **Step map** in the canvas toolbar to see the whole path. The miniature track shades steps visible on the canvas and points to the selected step. Click the track or use its keyboard controls to browse. Home and End select the start and outcome. Search by step type or displayed text, including a recorded field and value. A number such as 12 or #12 finds that exact position. Choose a result or press Enter in the search field to jump to the first match. The map closes, the step receives keyboard focus, and its settings open in the inspector. Escape returns to the map button.

Validation links also bring the step into view while focusing its inspector. Map navigation leaves the draft revision intact. The [browser walkthrough](../../scripts/browser-test.mjs) exercises search, focus, pointer and keyboard navigation, mobile accessibility and validation against a 128-step draft.

## Provider and manager handoffs (E06 and E09)

In **My work**, providers can combine service, status and text filters, search by run ID, and sort by deadline, step opening time or service name. Ten assignments appear per page. Due and overdue filters use the deadline itself. The queue reads current assignments from the workspace and paginates in the browser.

In **Reports**, select a person in Team workload or a service in Longest waits to inspect the matching assignment queue. Filters for owner, service, and waiting state can be combined. Personal approval decisions and completed outcomes stay accessible independently of queue filters. Step age uses the task-opening or approval-request event. Older tasks without this event show no opening time.

Open **View handoff** to see internal notes and transfers in audit order. The current provider and workspace managers can post while a provider task is open. Reassignment transfers provider access immediately. Managers can read the journal after completion. A requester can see their own progress and conversations. Internal notes stay out of requester progress, mail and audit payloads. The note and its audit reference commit together, and repeating the same note ID and contents on the current assignment is safe.

The [handoff tests](../../test/handoff.test.ts), [upgrade test](../../test/upgrade.test.ts) and [four-account walkthrough](../../scripts/browser-test.mjs) cover revision checks, privacy, note replay, migration of a waiting task, transfers, historical access, queue paging and mobile layout. This increment handles individual assignments. Group ownership and capacity planning remain open.

## Organization, team queues and conditional software routing

**People → Organization** manages departments, provider team membership and reporting lines. A designer can set a service owner team on the start step, route a provider task to a team, and route an approval to the requester's reporting manager. Changing a reporting line updates pending dynamic approvals. Removing a provider from a team returns their unfinished team tasks to the queue. Existing assignments to individuals retain their original behavior.

In **Workflows**, choose **Routed software access** as the starting point. Set the provider task's team before publishing. The condition asks for an application name. The exact answer **Standard bundle** goes straight to fulfillment. Other answers go to the reporting manager. A decline ends with its configured reason. A requester without a reporting line waits for an administrator to assign a manager in People. Reports identifies the affected assignment. My work lists claimable tasks separately from assigned tasks. Claim and release use assignment revisions, and a claim transfers access to notes and files.

A condition evaluates a text intake answer against a configured literal. Matched jumps to a later step and Otherwise continues to the next step. Publication validates the question and destination. The simulator uses the same comparison as the worker. A shorthand condition on an approval can bypass that step on an exact match. The pinned workflow records the rule, and the run records its route. Service owner metadata identifies accountability. Catalog eligibility by team, richer predicates, parallel branches and automated provisioning are subsequent work.

Verification on December 11 passed strict TypeScript checking, the application build, all 48 automated tests, and the four-account routing walkthrough. The upgrade test resumes an individual task created before the organization schema. The routing test covers both branch outcomes, concurrent claim, membership removal, reporting-line repair and cross-tenant isolation.

See the [routing tests](../../test/organization-routing.test.ts), [upgrade test](../../test/upgrade.test.ts) and [signed-in browser walkthrough](../../scripts/browser-test.mjs).

## December 12, 2026 · Request fulfillment and external integrations

**New Request** opens a shared entry point for services, equipment, facilities and general needs. Requesters can select a visible record, attach evidence and save a partially filled request for later. Managers receive unassigned requests and supply the first provider's instructions. Providers see both directly assigned tasks and claimable team tasks. A current approver can delegate a decision to another eligible manager with a reason. The requester cannot become the delegate. Search results and notifications recheck role and ownership.

The builder and worker support elapsed waits, named signals, joined child workflows, recurring starts, requester updates and Entra group membership. Publications pin working calendars, holidays and optional clock pauses during requester clarification. Seven starter templates include monitoring incident response. Signed inbound mail can start a request or answer a specific question. Signed outbound webhook subscriptions retain their delivery identity through retry. Reports include median and 90th-percentile step duration and deadline attainment. Administrators can export audit pages, transfer published graphs into new drafts and preview bulk equipment and location imports. Import validates workspace custodians and detects conflicts. A failed batch rolls back all its additions. Identical and concurrent retries preserve each record and its audit entry. [Directory acceptance tests](../../test/service-directory.test.ts)

Verification used strict TypeScript, the optimized browser build and 63 automated tests. The four-account browser flow supplies the requester, provider, approver and administrator, exercises the shared navigation, both approval outcomes, assignment, notification navigation, Entra fallback, audit download, workflow transfer, SMTP capture and mobile layout. Automated accessibility scans cover light and dark modes. The upgrade suite resumes a waiting workflow created on an earlier schema.

My work now filters and pages assignments in PostgreSQL. A single-provider fixture with 1,001 tasks returned at most ten task records per response. Over 20 sequential page reads, the median was 238 ms, the 95th percentile was 248 ms and the largest JSON result was 3,635 bytes. The timings include the application transaction in Docker Desktop and exclude browser rendering. The test also checks a deep link to the last page and another provider’s access. Workflow conditions support equality and inequality, case-sensitive text containment, and before/after calendar dates. Missing answers take the Otherwise path. [Queue regression](../../test/task-page.test.ts) · [Routing regression](../../test/organization-routing.test.ts)

A database restore rehearsal verified tenant isolation and publication references. A separate cold copy of PostgreSQL, signing, SMTP capture and receipt storage preserved a session, a privately assigned imported asset with its original ID, captured email and a delivery receipt. Reimporting the equipment file on the restored stack found the existing record. The restored worker completed an in-flight task while its source request stayed waiting. These rehearsals used synthetic data. Hardware-scale load testing, retention and legal hold, full tenant interchange, cancellation and external compensation, and live provider qualification remain open. [Current integration plan](PLATFORM-INTEGRATION-PLAN.md) · [Integration contracts and recovery](INTEGRATIONS-AND-RECOVERY.md) · [Architecture decision](../00-governance/ADR-004-INTEGRATION-BOUNDARIES.md)

## December 12, 2026 · Access, departmental work and withdrawal

The account screen supports password changes and revocation of other devices. Recovery uses Better Auth and a separately configured SMTP transport. Edge exercised delivery to a synthetic mailbox, a single-use reset link, session revocation and sign-in with the replacement password. Administrators can revoke unused invitations in People. [Account walkthrough](../../scripts/browser-account.mjs)

The onboarding setup publishes an employee service and three internal department workflows together. A provider sees the mapped employee and start date, and the manager's readiness decision opens after departmental work finishes. The requester can inspect each child from the parent request. A manager can adjust priority and see human and system waits. [Onboarding verification](../../test/onboarding.test.ts)

Requesters can submit a withdrawal reason. A manager sees pending and completed effects before deciding. Withdrawal preserves completed children and already-confirmed receipts, closes open work and appears in the requester timeline and service report. Team capacity is configured per provider per team in People and visible to managers, including missing allocations and unclaimed work. [Lifecycle decision](../00-governance/ADR-005-WORK-LIFECYCLE.md)

The worker handles transient failures per workspace with bounded backoff. Receipt delivery runs independently of transitions and deadlines. On Docker Desktop, one worker processed 64 synthetic three-step runs across three workspaces with four submitting clients per workspace. Request submission measured 10 ms median and 24 ms at the 95th percentile. Both eight-run workspaces finished in 544 ms and the 48-run workspace finished in 1,684 ms. All requests reached the expected outcome and each requester saw only its own runs. These timings measure one sample through the kernel and PostgreSQL. Browser latency, external integrations and long-running workloads require separate measurements. [Measurement script](../../scripts/measure-worker.ts)

Composite workflow exports now include the closure of pinned dependencies. Import maps destination actors, teams and groups, creates internal child drafts, and exposes a publication order. The cross-workspace regression imports a four-workflow onboarding service, publishes it in the destination, starts an employee request and checks the mapped individual and team assignments. Workflow Studio also supports all/any intake comparisons and simulation of directory fallback, transient errors, child launch recovery and declined child work. [Transfer tests](../../test/workflow-package.test.ts) · [Simulation tests](../../test/simulation.test.ts)

## December 12, 2026 · Shared workspace access, intake and source acceptance

An administrator can suspend and restore a member in People. Existing sessions lose access to the suspended workspace. Individual assignments return to triage, team assignments return to their queue, and an administrator can recover an unassigned approval. The original requester cannot become the replacement approver. Authorized attachment downloads now record the identity, role and file reference. The audit event records authorization to send the file. [Membership regression](../../test/member-access.test.ts) · [Attachment regression](../../test/workflow-services.test.ts)

The service builder supports editable starting values for portal questions. A draft can start with the requester's name, current reporting manager or sole personally assigned active record of the configured type. Hidden questions and ambiguous equipment assignments start blank. Reopening a draft preserves the requester's edits. Administration previews availability, audience and review-date changes across selected services. A concurrent edit invalidates the preview before any change is applied. [Intake defaults](../../test/intake-drafts.test.ts) · [Catalog controls](../../test/service-directory.test.ts)

Edge exercised the actual signed-source HTTP contract and a provider assignment. A root alert and repeated supporting alert produced one incident and one requester-visible update. A resolution signal submitted before the provider completed investigation advanced the waiting step. A signed status query using the supporting event ID returned the final outcome. The test also observed HTTP 429 and the Retry-After header. Temporary signing keys and test source configuration are removed by the rehearsal. [Monitoring walkthrough](../../scripts/browser-source.mjs)

A mixed-workload check started 208 workflows across eight synthetic workspaces through the kernel, with four concurrent submitting clients per workspace. It exercised 52 automatic updates, 52 tasks, 52 approvals and 52 receipt deliveries. All completed. Every receipt had a distinct confirmed identifier. Submission latency was 18 ms median and 26 ms at the 95th percentile. The seven smaller workspaces finished in 1.57–1.78 seconds. The 96-request workspace finished in 5.19 seconds. This is a burst measurement on Docker Desktop. [Reproduce with the mixed option](../../scripts/measure-worker.ts)

## December 12, 2026 · Role management and recovery

People supports adding and removing requester, provider and manager roles. A reason and the current membership revision are required. Removing provider or manager authority releases the applicable task or approval. Workspace access can be suspended and restored separately. Edge followed the grant and removal on a second signed-in account. It also followed notifications to the unclaimed team task and manager withdrawal review. [Membership regression](../../test/member-access.test.ts) · [Browser walkthrough](../../scripts/browser-test.mjs)

The database archive rehearsal restored 416 isolated test workspaces, 17,314 requests, 137 attachments and 12,394 events with migration 029. The four-store rehearsal verified account sign-in, the private equipment record, captured notification, original receipt, and worker resumption on an independent clone. Counts describe the synthetic dataset used for that rehearsal. [Database checks](../../scripts/rehearse-postgres-restore.sh) · [Four-store walkthrough](../../scripts/browser-restore.mjs)

Published services now surface due reviews to providers and managers on their owner team and to workspace administrators. A review records the publication, findings and next review date. Concurrent or revoked reviewers cannot replace an accepted decision. Source clients can download the OpenAPI contract and discover the fields of their eligible pinned service. Edge exercised both through the normal application. [Service policy tests](../../test/service-directory.test.ts) · [Signed source walkthrough](../../scripts/browser-source.mjs)

Workflow authors can combine nested all/any groups with typed comparisons. The editor, simulator, publisher and worker share the same rules, with three levels and sixteen comparisons per condition. Edge authored a nested rule, simulated both paths and submitted requests through the published workflow. A monitoring request can also carry a diagnostic link on an operator-approved HTTPS origin. The assigned provider can access it in the internal handoff. The requester timeline omits the link. [Routing regression](../../test/organization-routing.test.ts) · [Inbound regression](../../test/inbound.test.ts)

A five-minute mixed workload completed 3,000 runs over 50 waves in eight workspaces. The 32 submitting clients replayed selected starts and exercised automatic steps, provider tasks, approvals and receipts. Each workspace had the expected number of runs, all outcomes completed, and each receipt had a distinct confirmed ID. Median submission time was 11 ms and p95 was 34 ms. Wave completion p95 was 6.52 seconds with a slowest wave of 8.35 seconds. These are Docker Desktop kernel measurements. [Reproduce with --soak](../../scripts/measure-worker.ts)

## December 12, 2026 · Email exceptions, scheduling and execution history

A configured gateway can hold unverified senders, unclear replies and rejected attachments for administrator review. NounIQ retains identifying metadata while the gateway retains the original message. An administrator can request a verified retry or dismiss the message. The signed status endpoint reports the decision. Edge followed a held message through review, verified redelivery and duplicate suppression. [Gateway contract](INTEGRATIONS-AND-RECOVERY.md) · [Mail tests](../../test/email-intake.test.ts)

One-time and recurring schedules support a revised future start time. The dispatch transaction finishes a one-time schedule alongside its request. Attempting to resume a finished schedule or to change a stale schedule fails. [Schedule tests](../../test/schedules.test.ts)

The four home metric arrows now select the corresponding executions. The history filter is part of the URL and the server pages the results. Audit-page reads record the returned event range. Opening execution history records the snapshot an administrator saw. Repeated polling of the same snapshot coalesces within fifteen minutes. Access events stay out of requester progress and last-update calculations. [Dashboard tests](../../test/insights.test.ts) · [Audit tests](../../test/service-directory.test.ts)

## Workspace-defined record types

Administrators can publish a type in Administration, define typed fields and relationships, and create individually scoped records. Requesters can search those records, inspect visible relationships and attach them to a request or saved draft. The proposed authorization and migration policy is documented for owner review. [Schema decision](../00-governance/ADR-006-WORKSPACE-RECORDS.md) · [Record tests](../../test/noun-records.test.ts)

## December 12, 2026 · Workspace acceptance

The final TypeScript check and all 83 automated tests passed. Edge exercised four independently signed-in accounts across request entry, service and equipment intake, requester follow-up, team claims and transfers, manager decisions, workflow publication, transfers and reporting. Separate browser journeys covered workspace record publication through request submission, membership suspension and restoration, a three-department onboarding, a manager-reviewed withdrawal, password change and recovery, signed intake and mail review. Edge followed all 19 permitted sidebar destinations across those four accounts, checked that the active item and page survived refresh, and ran accessibility scans at each destination in both light and dark modes. Separate viewport checks covered selected mobile screens. [Browser acceptance](../../scripts/browser-test.mjs) · [Signed source and home drilldowns](../../scripts/browser-source.mjs) · [Account recovery](../../scripts/browser-account.mjs)

Managers can compare throughput and team assignment actions against a prior period and see which paths requests took in each published workflow version. Reporting ranges extend through 90 days. The role-specific Help menu explains how work gets assigned and opens the relevant queue. [Organization and routing coverage](../../test/organization-routing.test.ts)

A workspace can sign exports and require a trusted signature on imports. A newer signed standalone publication can update its earlier import after the administrator compares mapped steps. The update checks the current draft revision and protects local edits. Earlier publications and their requests retain their prior graphs. [Transfer contract and publisher configuration](INTEGRATIONS-AND-RECOVERY.md#signed-workflow-packages)

New workflow exports require destination mappings for referenced people, teams and directory groups, including standalone workflows. Earlier single-workflow files still import for manual review and publication validation. Outbound webhook signing keys support overlapping validity windows. Delivery retries preserve the event ID across key changes. An invalid or expired configured key set blocks sending until corrected. [Transfer coverage](../../test/workflow-package.test.ts) · [Webhook coverage](../../test/webhook.test.ts)

The final database archive rehearsal restored 728 synthetic workspaces, 26,266 requests, 209 files and 21,893 events through migration 034. A separate cold restore covered PostgreSQL, the Better Auth signing key, captured mail and the receipt store. The original session opened the clone, a private custom record retained its link to the correct equipment, a repeated receipt kept its identity, and a pending task completed on the clone while the original request stayed open. The source API responded 11.6 seconds after quiescing began. The recovered session and completed task were verified on the independent clone after 18.8 seconds. [Archive checks](../../scripts/rehearse-postgres-restore.sh) · [Independent restore walkthrough](../../scripts/browser-restore.mjs)

A monitoring source can opt into accepting a resolution that arrives before the alert or a related event. Signals retain their original workspace, actor and published workflow until a match arrives. The 24-hour hold is limited to 256 pending signals per source. Tests cover duplicate delivery, a concurrent correlation, expiry, a full queue and disabled buffering. [Monitoring integration](INTEGRATIONS-AND-RECOVERY.md) · [Regression](../../test/inbound.test.ts)

A second five-minute workload on the migration 034 build completed 1,260 requests across 21 waves in eight synthetic workspaces while the Edge suite ran on the same host. The 32 submitting clients recorded a median of 15 ms and p95 of 34 ms. Wave completion p95 was 13.64 seconds with a slowest wave of 14.51 seconds. The test checked successful outcomes and distinct confirmed receipts. Both runs are reported because database contents and competing host activity differed. [Workload driver](../../scripts/measure-worker.ts)

The workspace on port 4310 applied migration 034. Checksums matched the isolated acceptance build for both containers’ runtime source and migration files and for the browser JavaScript and CSS. Edge opened the shared sign-in screen and switched between the sign-in and account creation forms. The role and integration walkthroughs used independent synthetic workspaces.

The organization still owns acceptance of live Entra grants, monitoring and mail delivery, directory credentials and irreversible external changes. Automated accessibility scans and synthetic workloads supply reproducible technical evidence. Design-partner usability, assistive-technology review and representative organizational traffic remain open. The requirements matrix identifies further engineering and undecided product features per requirement. [Integration plan](PLATFORM-INTEGRATION-PLAN.md)

## December 12, 2026 — workflow transfers, fulfillment and requester acceptance

Migration 039 passed 90 database and application tests and TypeScript checks. Edge ran separate signed-in requester, provider, manager and administrator sessions. All 19 permitted sidebar destinations passed the automated light and dark accessibility scans. The shared workspace on port 4310 was updated from the tested images. Its served JavaScript and CSS matched the test instance. [Browser walkthrough](../../scripts/browser-test.mjs) · [Signed source walkthrough](../../scripts/browser-source.mjs)

- An administrator imported a signed workflow bundle with pinned children, resolved a conflict against local edits and published the family together. Tests also covered invalid signatures, stale reviews, ambiguous mappings, rollback and runs pinned before the upgrade. [Upgrade decision](../00-governance/ADR-007-PACKAGE-UPGRADES.md)
- A requester submitted equipment work and a manager assigned the provider. The provider recorded issue and return against the item, and the requester and administrator saw the corresponding custody records. A manager reviewing a withdrawal could assign private follow-up instructions, and the original requester saw the reported disposition. Opening verification evidence was audited separately. [Equipment tests](../../test/equipment.test.ts) · [Withdrawal tests](../../test/withdrawal.test.ts)
- The Report an issue template required the original requester to accept the proposed fix. Edge exercised the authored setting, simulation, negative response, second proposal, positive response and closure. An old publication retained its existing completion behavior. [Resolution tests](../../test/resolution.test.ts) · [Upgrade test](../../test/upgrade.test.ts)
- An authenticated mail gateway reported a bounce that appeared under Administration → Email. The tests covered stale leases, conflicting terminal reports, out-of-order delay, deduplication and another workspace’s message. The signed timeline exposed public progress and excluded the internal diagnostic link. The manager could inspect staffing allocation changes. [Notification tests](../../test/workflow-services.test.ts) · [Signed source tests](../../test/inbound.test.ts)
- The native workspace archive staged one workspace with its private file, two publications, original audit sequence and waiting provider task. The test rejected a changed digest and a mixed-workspace archive. Restoring the single tenant created a database closed to the application and worker roles. The independent whole-database restore checked 1,025 workspaces, 34,180 requests, 31,816 waiting requests, 273 attachments and 31,325 audit events. The four-store rehearsal restored PostgreSQL, the session signing key, email capture and external receipts. The source API recovered in 11.6 seconds and the cloned session and task outcome were verified in 20.2 seconds from quiescence. [Workspace archive test](../../test/workspace-archive.test.ts) · [Cold restore](../../scripts/browser-restore.mjs)

## December 12, 2026 — equipment returns, directory controls and worker queues

- An Edge borrower requested return of an issued laptop. The manager assigned the receiving provider in Reports. My work explained why completion was disabled until the provider recorded receipt of the same inventory item. The borrower’s active loan then disappeared, and the administrator could see the completed custody record. The database checks cover concurrent requests, repeated submission keys, a restricted or archived asset, the wrong borrower and attempted early completion. [Custody tests](../../test/equipment.test.ts) · [Browser walkthrough](../../scripts/browser-test.mjs)
- A manager changed a running branch timer with a reason. The requester saw the updated schedule and a public timeline entry. The private reason was visible only in authorized operations. Tests covered two simultaneous retries, stale changes, past dates, permissions and eventual completion. [Coordination tests](../../test/coordination.test.ts)
- The worker now gives every eligible workspace a turn and then spends up to seven further rounds on workspaces that made progress in database-local execution. The receipt, email, directory and webhook workers keep independent schedules. In two successive acceptance workspaces on the same host, the maximum time between submission and assignment for 11 onboarding tasks was 28.66 seconds before the change and 4.06 seconds after it. These are observed run timings. A regression test verifies that an active workspace cannot skip the first turn of a quiet one. [Worker polling tests](../../test/worker-poll.test.ts)
- Four concurrent signed monitoring clients submitted 48 root deliveries, 32 related deliveries and 16 early resolution signals. The service created 16 incidents. Each progressed through provider work, recorded its linked sensor observation once, and reached one completed outcome. Two measured runs took 14.3 and 26.8 seconds on Docker Desktop. [Signed-source walkthrough](../../scripts/browser-source.mjs)
- A separate installation on new Docker volumes applied all migrations through 041. Edge created an account and workspace, submitted an unlisted equipment request from the header, assigned it in Reports, completed it in My work and verified the requester’s outcome after reloading. All 19 role-permitted sidebar destinations also passed light and dark automated accessibility scans and a 320 CSS-pixel layout check with forced colors and reduced motion enabled. The temporary installation and volumes were removed.
- Before the worker scheduling change, a 15-minute synthetic workload completed 2,640 mixed requests over 44 waves in eight workspaces with 32 submitting clients. Including the last wave, elapsed time was 932.3 seconds. The submission median was 14 ms and p95 was 43 ms. Wave completion p95 was 32.49 seconds. All requests reached their expected outcome and all receipts had distinct confirmed IDs. [Workload driver](../../scripts/measure-worker.ts)
- In the builder, Edge rehearsed both paused directory dispatch and a permission refusal. The first path required resumption, and the second required manual verification. On the live synthetic request, an administrator paused dispatch, a manager delegated approval, the requester saw the pause, and the provider received fallback work when dispatch resumed without a configured tenant. The administrator exported the audit history. [Directory integration tests](../../test/entra.test.ts) · [Simulation tests](../../test/simulation.test.ts)
- The revised worker completed 2,820 mixed requests across eight workspaces in 302.2 seconds with 32 submitting clients. All 705 receipts had distinct confirmed IDs. The submission median was 17 ms and p95 was 60 ms. Wave completion p95 was 5.31 seconds, with a slowest wave of 6.60 seconds. The two workload runs had different durations, database contents and competing host activity. The measurements apply to these synthetic workloads.
- A PostgreSQL restoration on migration 041 verified 1,246 workspaces, 39,892 requests, 36,984 waiting runs, 322 attachments and 38,615 audit events. The independent four-store cold restore brought the source API back in 12.3 seconds and verified the cloned session and task in 19.7 seconds from quiescence. The original task stayed waiting and the recovered receipt retained its identity on replay. The Linux restore script now has a Git line-ending rule for Windows checkouts. [Database restore](../../scripts/rehearse-postgres-restore.sh) · [Four-store restore](../../scripts/browser-restore.mjs)
- On the shared workspace at port 4310, a synthetic user submitted an equipment request and received a provider assignment before the update from 039 to 041. After the update, the same signed-in browser session found the assigned task, completed it, and verified the requester outcome after reload. The shared JavaScript and CSS matched the isolated acceptance build. Checksums for the runtime source, migrations and operator scripts matched across the shared and tested API and worker containers. The test account and its independent workspace remain separate from other users’ records.

The final `npm run test:acceptance` command exited successfully. All 93 automated tests, TypeScript checks, four-role Edge walkthroughs, directory and signed integration scenarios, accessibility checks and both restore rehearsals passed. The final database restore checked 1,292 synthetic workspaces, 41,058 requests, 38,022 waiting runs, 332 attachments and 40,300 audit events. The source API recovered in 13.7 seconds. The restored session and pending task completed verification in 22.9 seconds from quiescence. [Acceptance runner](../../scripts/acceptance.mjs) · [Requirement-by-requirement status](PLATFORM-INTEGRATION-PLAN.md#requirements-coverage)

## December 12, 2026 — requester history, manager queues and duplicate review

- **Requesters** can find older submissions by ID, title, service or outcome, filter by status and open a link directly to the right page. Intake checks for relevant open work across the requester’s own history. Catalog and scheduling screens can fetch published services independently of request history. The database test exercises 1,001 submissions, including an inaccessible request, an old link and an open request outside the first page. [Requester history tests](../../test/request-page.test.ts)
- **Managers** can independently search and page assigned work, approvals and system waits. Aggregate workload and owner/service filters include all open assignments. The database test creates 1,013 assignments and exercises 20 pages. A matching assignment keeps its handoff editor open when filters change. [Manager queue tests](../../test/manager-page.test.ts) · [Browser walkthrough](../../scripts/browser-test.mjs)
- **Duplicate review** lets managers link, redirect or unlink reports from different requesters with a private reason. Concurrent opposing links cannot create a cycle. The original workflows and their separate requester progress continue. Search and review reads leave an audit record. A one-workspace archive now tests restoration of the private review, its target and replay of the original decision. [Duplicate review](../../test/duplicate-review.test.ts) · [Workspace archive](../../test/workspace-archive.test.ts)
- **Administration** loads the selected member’s Entra mapping. Concurrent edits require review of the latest saved mapping. Nonempty directory mappings and equipment custody pages leave a read audit that identifies the viewer and resource without copying private data into the audit cause. Migration 042 indexes those reads. Migration 043 stores duplicate decisions with immutable revisions and workspace-scoped references. [Directory tests](../../test/coordination.test.ts) · [Custody tests](../../test/equipment.test.ts)
- **Integration authors** can use a dependency-free Node source client for all nine monitoring and mail commands. It signs the body sent to the server, supports original and named rotating keys, and returns the response status and retry interval to the adapter. Contract tests check non-ASCII data, key selection, rate limits and redirects. [Source client](../../src/source-client.ts) · [Client tests](../../test/source-client.test.ts)

The 98 automated tests passed. With 1,013 open assignments and 20 sampled manager pages, database-backed reads measured 38.8 ms at the median and 52.5 ms at p95. The largest manager response was 23,265 bytes. The first requester history response for 1,001 submissions was 5,377 bytes. These are synthetic single-host measurements.

The full acceptance command exited successfully on migration 043. Edge exercised complete requester, provider, manager and administrator workflows, both approval outcomes, attachment access, handoff and escalation, identity-edit conflict recovery, direct links, duplicate review, directory dispatch fallback, software and equipment requests, and restored-session continuity. All 19 permitted sidebar destinations passed light and dark accessibility scans and 320-pixel layout checks. The request-history and duplicate-link editors also passed the two-theme scans. The signed client’s synthetic burst completed 16 incidents from 48 root submissions, 32 related submissions and 16 early resolution signals in 15.7 seconds. [Full runner](../../scripts/acceptance.mjs) · [Signed browser walkthrough](../../scripts/browser-source.mjs)

The PostgreSQL restore checked 1,577 workspaces, 56,225 requests, 51,455 waiting requests, 391 files and 50,103 events. The four-store restore verified the session, receipt and pending task on its isolated clone in 17.8 seconds from quiescence. The source API resumed in 10.9 seconds and its original task stayed waiting. [Restore rehearsal](../../scripts/browser-restore.mjs)

On the shared app at port 4310, an already signed-in synthetic user completed an equipment assignment created on migration 041 and saw the requester outcome after migration 043. Eight served files matched the accepted build byte for byte, including the workspace bundle, SilicaUI stylesheet and account screens. Fresh Edge sessions then repeated requester search and direct links, manager assignment and duplicate review, and header request entry through equipment issue and return. These checks created isolated synthetic accounts and workspaces in the shared installation.

## December 12, 2026 — approval coverage and fulfillment outcomes

Engineering implemented and exercised these changes in Docker Desktop and Microsoft Edge. Product review remains open on [ADR-008](../00-governance/ADR-008-APPROVAL-COVERAGE.md).

| Requirement and entry point | Behavior and failure checks |
|---|---|
| FR-005, FR-008 and FR-010 · Reports | Migration 044 adds scheduled approval coverage and optional requester-facing explanations. Existing and incoming approvals transfer, excluding the temporary manager's own requests. Checks include restart across schedule boundaries, membership changes, stale assignment, private reason, notice and attachment access and return of pending work. [Coverage tests](../../test/approval-coverage.test.ts) |
| FR-004, FR-009 and FR-014 · Workflows | Migration 045 supports opt-in automatic decline when an approval expires. Existing deadlines continue to escalate. Edge configured and simulated expiry and waited through a real one-minute deadline. The late decision failed. No person was recorded as having declined. [Browser checks](../../scripts/browser-test.mjs) |
| FR-005 and FR-006 · My work | Migration 046 adds requester notifications and subscription delivery for manual access failure. No license, funding, eligibility and service unavailability have explicit outcomes. A manager could not submit a provider decision and a refused grant skipped the downstream success message. The positive manual path was also exercised. [Coordination](../../test/coordination.test.ts) |
| FR-006, FR-007, FR-012 and FR-014 · Requests and My work | Migration 047 adds one-time reminders, withdrawal of ordinary questions and resumption of the paused deadline. A reminder reply reaches the same question. Concurrent repeats generate a single reminder. The provider cannot withdraw a confirmation requirement or record a requester response. [Question tests](../../test/clarifications.test.ts) · [Signed email](../../test/email-intake.test.ts) |
| FR-013 and FR-017 · My work and Reports | Migration 048 distinguishes suspected false alarms in the manager review queue. The assigned responder can flag an external incident. Manager confirmation closes it as cancelled, with an explicit outcome. Repeated delivery returns the same run, a new late signal fails and the signed timeline excludes the explanation. [Monitoring tests](../../test/inbound.test.ts) |
| FR-001, FR-004 and FR-006 · Requests | Waiting for me includes unanswered questions under a requester's own related workflows. The parent points to the team needing a response. An Edge walkthrough linked duplicate hires, withdrew one independently, answered IT about a missing laptop by keyboard at 320 pixels, and cancelled the remaining hire. All three departments closed for each withdrawal and no readiness decision remained. [Onboarding exceptions](../../scripts/browser-onboarding-exceptions.mjs) |

The monitoring workflow used a signed synthetic source. Email went to the capture service. The Entra run exercised dispatch and provider fallback without granting directory access. Live organizational validation still requires authorized identities, group and source mappings, and mail routes. See [requirements and remaining decisions](PLATFORM-INTEGRATION-PLAN.md).

### Verification on migration 048

- The first passing full acceptance run included 103 automated tests and the TypeScript check. The synthetic PostgreSQL restore checked 1,782 workspaces, 69,151 requests, 61,784 waiting runs, 449 files and 57,805 events. The four-store rehearsal restored a session, a pending task, captured mail and a receipt on an isolated clone. The task completed only on the clone.
- In a separate test project, the revised sidebar destinations and provider filters passed the four-role Edge walkthrough. Provider Home puts the team queue above assignments. My work reverses that order. Each total filters and focuses the queue. Reports expands service performance. The backend source, dependency manifests and migrations in the two tested projects matched across 93 files.
- An Edge session signed in on migration 043, created an equipment request, assigned a provider and stayed signed in through migrations 044–048. The same session finished that task and read its outcome after the upgrade. The shared installation reported 048-false-alarm.sql. Eight served assets matched the final integration build by SHA-256. Fresh synthetic accounts on the shared installation passed all 19 role and page destinations, keyboard filtering, service reporting, light and dark accessibility scans, 320-pixel layout checks, header request entry, equipment assignment and return, question follow-up, rework and confirmation.
- The independent suite including the [operator queue snapshot test](../../test/queue-health.test.ts) passed 104 of 104 tests. The one-off worker command identified one paused deadline, one blocked mail item and one expired mail lease in a synthetic workspace. The test rejects a non-worker, checks tenant context after reuse and verifies that the result excludes private content and identifiers. [Operator runbooks](OPERATOR-RUNBOOKS.md)
- In the expanded suite, 20 sequential database-backed pages of 1,013 manager assignments measured 41.4 ms median and 49.2 ms p95. The provider queue with 1,001 assignments measured 79.1 ms median and 108.2 ms p95. The requester response for 1,001 submissions was 5,397 bytes. These measurements reflect this test host under concurrent workloads. They are not service guarantees.

### Remaining evidence

Automated route scans cover specific states and viewport sizes. Manual assistive technology sessions, representative customer volumes, live directory or mail acceptance, WizeLens event ownership and migration of a customer export are unverified. Product review remains open for field confidentiality, retention and legal hold, multiple approvals, signatures and automatic reversals. The operator snapshot is point-in-time evidence. Central alerting, service-level objectives and incident ownership remain deployment decisions. This work made no external grants, mailbox changes or production rollout.

## December 12, 2026 — team assignment, saved views and worker discovery

Engineering verification used Docker Desktop, PostgreSQL, Better Auth and separate Microsoft Edge sessions. The [quality matrix](QUALITY-STRATEGY.md#repeatable-role-and-workflow-checks) maps the six journeys to the browser and database checks. Product and operations acceptance remain with the designated organization owners.

| Scope | Implementation and checks |
|---|---|
| 049 · FR-006, FR-007, FR-008, FR-010 and FR-015 | Private saved views on personal request history, assigned work, manager queues and admin execution history. Browser checks save, reload, apply by keyboard, replace and remove a view per role. Database tests exercise a different member, another tenant, concurrent retries, invalid filters, removal of private values, stale revision and suspended access. [Tests](../../test/saved-views.test.ts) |
| 050 · FR-001, FR-005, FR-007, FR-008, FR-010 and FR-011 | **Reports → Assignment queue** offers **Assign to team** and **Change team** for eligible manager triage. The browser transferred a claimed task, denied the former provider's completion and handoff reads, then verified the new provider could claim and close it. Internal instructions stayed out of the requester result and audit payload. The fixed team test rejects the manager override. The search test covers 1,001 unclaimed tasks, priority, last page and links. Transfer reports retain each original claim. [Routing tests](../../test/team-triage.test.ts) · [Proposed decision](../00-governance/ADR-009-TEAM-TRIAGE-AND-VIEWS.md) |
| 051 · FR-004, FR-005, FR-012, FR-013, FR-014 and FR-017 | The worker discovers eligible workspaces separately for each queue. Coverage, join readiness, scheduled starts, signal cleanup, tenant membership, deadlines, receipt leases, mail, webhook subscription state and directory pauses have specific checks. [Discovery tests](../../test/worker-discovery.test.ts) · [Proposed decision](../00-governance/ADR-010-WORKER-DISCOVERY.md) |

### Defects identified while exercising populated workspaces

- At 320 CSS pixels the report tables scrolled horizontally and could not receive keyboard focus. All six report containers now have a focus target and a descriptive region name. The [narrow browser run](../../scripts/browser-queue-mobile.mjs) verified the right-arrow key moved the capacity table. It scanned five populated states in both themes, used the header to submit equipment work, restored manager search after reload, navigated both queue pages and verified a private handoff through closure.
- The duplicate-review walkthrough could select the search result again while a save was still pending. The editor hides the picker during submission and the test waits for the saved state before opening the primary request.
- With 1,942 workspaces, all ten Office checks tasks took 19.367 seconds from first start to last queue event. The second page missed its 15-second browser deadline. With migration 051 the same interval was 0.369 seconds on the growing test database. The first browser repeat took 2.449 seconds through visible pagination, including navigation. These measurements compare two runs on this host. They are not service guarantees.
- After the fixes the automated suite passed 109 tests with no failures, cancellations or skips. With 1,013 assignments the manager query took 62.1 ms at the median and 79.0 ms at the 95th percentile over 20 pages. With 1,001 personal tasks the corresponding times were 48.2 and 60.3 ms. The largest responses were 24,858 and 5,135 bytes respectively.

### Verification on migration 051

- Two successive ten-task batches took 0.369 and 0.258 seconds in PostgreSQL. The Edge times to see pagination were 2.449 and 2.472 seconds. At the second inspection the database contained 2,060 workspaces.
- The manager withdrawal test previously opened a review between completion of a provider step and the committed signal wait. The kernel rejected the stale review. The browser now requires the wait event and waiting state before proceeding. Both the focused rehearsal and the four-account walkthrough passed. [Stale decision regression](../../test/withdrawal.test.ts)
- All 19 permitted destinations passed in four signed-in roles. Browser checks covered refresh, shared navigation, heading and keyboard focus, 320-pixel layout, light and dark themes, forced colors and reduced motion. The account run changed a password, revoked a second session, completed captured email recovery, rejected a reused link and signed in again.
- The signed source scenario verified service discovery, mail review, rejection of an edited package, overlap during key rotation, status, early recovery, manager resolution of a false alarm, duplicate handling and a rate limit. A repeat of 48 starts, 32 linked events and 16 early recoveries produced 16 completed incidents in 0.9 seconds. The independent test service and captured mailbox do not verify a customer directory or gateway.
- The first restore on this build found two test workspaces whose fixture had paused directory dispatch by updating one database flag. It omitted the administrator reason and revision. Both workspaces had no worker. The administrator command restored a consistent pause and audit record in each. The fixture now uses that command. No restore safeguard was relaxed. The full browser sequence had already passed. All 109 automatic tests, the TypeScript check and both restore procedures then passed on re-execution. This evidence spans multiple invocations.
- The database rehearsal checked 2,114 synthetic workspaces, 93,478 requests, 82,258 waiting runs, 536 files and 68,984 events. The separate restore test recovered PostgreSQL, the authentication signing key, captured mail and the receipt ledger. Its assertions verify the session, repeated receipt identity and completion on the clone while the source remains waiting.
- The shared Docker project reported `051-worker-discovery.sql`. A browser authenticated on 048 submitted an equipment request and assigned it before the upgrade. After the upgrade the same session opened and completed the task and observed the completed requester outcome. The continuity script uses availability of the saved views endpoint as its readiness check. The migration ledger establishes the final build number.

- On localhost:4310 the eight served page, script, stylesheet and image hashes matched the integration build. Fresh synthetic workspaces passed the keyboard and 320-pixel equipment walkthrough, saved views with all four roles, wrong-team transfer, loss of access, withdrawal, follow-up and private evidence. Ten workflow starts took 2.476 seconds through visible pagination in the shared browser test. The user’s active browser tab was left in place.

### Remaining acceptance boundaries

Real Entra, organizational email, WizeLens and hire-record integration require authorized environments and mappings. Live content scanning requires an approved engine and file handling policy. Customer migration, retention, legal hold, automatic reversal, field privacy, dual control and federation require organization decisions. Load and restore timings are measurements on synthetic records. Independent operational review, customer-scale stress, assistive-technology user testing and product signoff remain outstanding. [Requirements matrix and dependencies](PLATFORM-INTEGRATION-PLAN.md#what-still-needs-integration-or-acceptance)

## December 12, 2026 · Request conversations and workflow controls

### Decisions and behavior

- [Shared updates](../00-governance/ADR-011-REQUEST-UPDATES.md) let requesters and assigned providers exchange progress messages. Internal notes remain separate. A new assignee gets the shared history and the prior provider loses access. The requester retains the conversation after completion. A message cannot stand in for a required answer or resolution decision.
- Notifications show unread items and due service reviews. Members can mark one item or the visible batch as read. Current membership, task ownership, active team membership and outstanding decisions determine which actionable notices remain visible.
- Header search now finds unclaimed tasks by team, service and ID without exposing a request title before claim. Administrators can find a managed member and inspect an execution by ID. Provider task links and inspected executions survive reload. A moved task no longer falls through to another task in the list.
- Provider browser forms send the assignment revision with a question, resolution proposal, follow-up report or completion. Earlier clients can still submit an unversioned completion. The server always checks the current provider and the task state.
- The audit trail records access to nonempty internal journals and workspace member access lists. Background polling of an unchanged result is grouped for 15 minutes. The event stores a digest and count, excluding note text.

### Defects reproduced and corrected

- During a draft save, the editor could silently discard clicks on Validate, Preview path and Test run. Those controls now use the graph in the editor independently of the save. The [manager scenario](../../scripts/browser-test.mjs) holds the draft request open until all three controls have run. The simulated deadline, published timeout, requester outcome and rejection of a late approval passed.
- Hovering over the unread filter in light mode gave the button text a contrast ratio of 1.07 to 1. Restricting the popup's hover rule to plain buttons restored the SilicaUI button colors. Automated checks passed in light and dark modes on a 320-pixel viewport.
- [Request update tests](../../test/request-updates.test.ts) cover replay, isolation, assignment changes, paging and closure. The mobile browser changed the assignment twice with a draft open and dropped a successful response. Reusing the same submission left exactly one message. The [workspace staging check](../../test/workspace-archive.test.ts) retrieved the original message and replayed it once without duplication.

### Additional browser check

Two providers from the same team opened one unclaimed request in separate Edge sessions. The test held both claim submissions until both had arrived, then released them together. One succeeded with HTTP 200. The other received HTTP 409 and saw the assignment change warning. Its attempt to retrieve the private conversation returned HTTP 404. The winning provider completed the task and the requester saw the completed state. This was a separate synthetic exercise in addition to the automated database concurrency tests.

### Full acceptance on migration 052

After the fixes, `npm run test:acceptance` ran from the initial script checks and Docker build through both restores in one uninterrupted run. All 110 tests passed, with zero failures, cancellations or skips. Strict TypeScript checking passed. The isolated environment used synthetic accounts and data.

- The four signed-in roles exercised all 19 permitted navigation destinations and their reloads. Edge checks included keyboard navigation, light and dark accessibility scans, forced colors, reduced motion and 320-pixel layouts. The account check exercised password change, revoking a second session, captured email recovery, single-use reset and sign-in.
- The browser exercised service and equipment intake, team and personal queues, transfer, required replies, shared messages, confirmation and rework, branching onboarding and cancellation, approval coverage and expiry, duplicate review, manual access refusal, equipment return, attachments and revocation, saved views, visual authoring, publication, reporting and execution history. [Scenario map](QUALITY-STRATEGY.md#repeatable-role-and-workflow-checks)
- With 1,013 assignments, manager pages took 58.1 ms at the median and 93.4 ms at the 95th percentile over 20 pages. For 1,001 provider tasks the times were 46.0 and 54.3 ms. The 320-pixel browser saw ten starts reach a paged team queue in 2.498 seconds including navigation.
- Signed test scenarios covered discovery, package import and upgrade, credential rotation, mail reports, repeated delivery, false alarms, and 48 submissions with 32 linked events and 16 early resolution signals. The 16 distinct incidents completed in 2.3 seconds.
- The database restore checked 2,239 synthetic workspaces, 102,413 requests, 89,437 waiting runs, 565 files and 74,956 events, including message-to-event references. In the separate four-store recovery check, the source API responded after 12.1 seconds. At 18.6 seconds the recovered session and completed task outcome were verified. The conversation survived, the same receipt retained its ID and the source assignment remained waiting.
- The shared workspace received the tested application and migration. A signed-in synthetic user on 051 started and assigned an equipment request. The same Edge session completed the original assignment on 052 and read its requester outcome. The eight browser assets matched the acceptance stack by SHA-256. The four-account conversation, handoff, inbox, completion, member and execution checks passed again on port 4310.

### Remaining acceptance

These results cover the exercised paths. The [requirements matrix](PLATFORM-INTEGRATION-PLAN.md#what-still-needs-integration-or-acceptance) tracks undecided approval and reversal rules, retention and legal hold, field privacy, file scanning, customer data transfer, assisted user testing, sustained load and recovery objectives. Live organizational directories, mail and monitoring services have separate acceptance requirements.


## December 17, 2026 · Four-account Delivery lab walkthrough

### Changes verified

- Request intake keeps an equipment or place selection on a repeated category click. Linked records show a name at review, and unavailable selections cannot be submitted. Browse services opens the full catalog. The equipment entry and service controls fit narrow screens.
- Submitted requests, claimed tasks, releases and completions keep the current view, focus and URL consistent. Search refreshes while open, distinguishes similar results and prioritizes recent work. Requester, provider and manager paging moves focus to the results. Manager shortcuts lead to the relevant section in long queues.
- The initial handoff from unassigned work no longer implies a prior team. Closed conversations explain why replies are unavailable. Login prevents a second submission while waiting and explains rate limiting without changing the limit.

### Browser and database evidence

- In separate Edge sessions, the requester, two providers and manager visited all 11 permitted account and destination combinations, applied eight saved views and opened 41 distinct sample links. Both providers checked the three shared team links. The three remaining guide links belong to an administrator outside this group.
- Eight additional requests reached a final state in Delivery lab. Six completed, one was declined and one was withdrawn. The walkthrough covered equipment triage and team transfer, software approval and denial, repair rework and confirmation, facilities withdrawal, direct dispatch, and a custom record handoff. The replacement provider saw the internal note, the former provider lost access and the requester saw the shared reply. All eight requester links reopened and the final states matched PostgreSQL. These test records remain in the workspace.
- Requests submitted, requests completed and human steps closed matched the event history for all four UTC periods. The counts were 22/8/12 over seven days, 68/37/46 over 14 days, 114/80/104 over 30 days and 264/222/290 over 90 days. The all-time service table matched 274 runs. Counts describe the test instant.
- The full `npm run test:acceptance` command passed from the start after the final fixes. TypeScript and 112 of 112 tests passed with none skipped. Separate browser checks covered 19 permitted destinations across four roles including an administrator, two themes, accessibility, account recovery and signed test integrations. Eleven browser and server files matched by SHA-256 on the shared and acceptance APIs.
- Both recovery rehearsals passed. The database restore checked 2,371 workspaces, 132,912 requests, 96,639 waiting runs, 595 files and 167,470 events. The source API responded after 20.1 seconds. The recovered session and task outcome were verified after 28.7 seconds. Messages and receipt identity survived and the source request remained waiting.

### Remaining acceptance

The guided tests used Edge, automated accessibility checks and controlled integrations. Human assistive technology testing, live external systems, sustained load and the outstanding product decisions in the [requirements matrix](PLATFORM-INTEGRATION-PLAN.md#what-still-needs-integration-or-acceptance) remain separate. The next product dependency is a decision on approval and reversal rules before extending those workflows.

## December 17, 2026 · Shared SilicaUI views and supplied brand assets

- The workspace uses SilicaUI for the application shell, shared inputs, buttons, file selection, fieldsets, disclosures, alerts, tables, cards and display toggles. A TypeScript syntax tree check detects new raw equivalents. The vertical workflow navigation slider remains native for its step labels and top-to-bottom pointer mapping. Application styling still governs charts, workflow geometry and responsive page composition.
- Services, Assets, Places, People, workflow definitions and execution history share one collection component. Rows and cards share actions, filtering and authorization. The selected layout also applies to request history, assigned work and report tables. Browser preference keys include user, workspace, role and view. The official horizontal SVGs, favicon and device icons ship in the Docker image.
- In Delivery lab, two providers sharing one browser profile kept independent choices and retained the selected task. The four permanent accounts saw matching result counts with both layouts. Edge checks covered 320, 390, 768, 1024 and 1440 pixel workspace widths and light and dark themes. Fourteen application and asset files matched the isolated test stack by SHA-256.
- After restarting the unexpectedly stopped lab database and the separate test mail capture service, the final clean acceptance run passed TypeScript, 113 of 113 tests, seven display scenarios, all 19 permitted sidebar destinations, the workflow walkthrough, signed test integrations and both restores. The database rehearsal checked 2,559 workspaces, 145,793 requests, 107,393 waiting runs, 638 files and 174,188 events. The recovered session and task outcome were verified at 31.6 seconds.
- Browser checks use Edge viewport emulation. Physical devices and human assistive technology testing remain separate. The application has authenticated workspace intake and signed source intake. A public marketing site and unauthenticated tenant submission portal are absent. Public intake would require a decision on requester identity and the visibility of submitted requests before implementation.

## December 17, 2026 - Marketing website and customer support

- The website at `/` provides an interactive example, account creation and portal discovery. Existing account management, recovery and workspace links remain available. SilicaUI controls and the supplied logo are shared with the application.
- Administration publishes a reserved address, title, introduction, accent and up to eight topics. Each topic accepts a subject and a response to a configured prompt. Customers use a separate Better Auth mailbox challenge. Requests follow the managed workflow to a provider or manager triage. Shared messages, follow-up questions, rework, resolution confirmation and completion use the existing workflow history. See [ADR-012](../00-governance/ADR-012-SUPPORT-PORTALS.md).
- Edge passed the website, portal, admin and four-role browser tests. Public checks covered 320 to 1600 pixels. Additional tests covered separate tenants using one email, isolation between customers, denial after disabling, retries, code replay, resending, a staff session opening a public link, and Mailpit notifications. In Delivery lab, three example requests reached two named providers and manager triage, then closed with replies. Customer history persisted across verification sessions.
- TypeScript and 114 tests passed, including non-owner database isolation and staged workspace recovery. All browser scenarios passed in the acceptance run. The database restore script encountered Windows line endings. After normalizing them in the runner, `node scripts/acceptance.mjs --restore-only` passed the PostgreSQL and full-stack browser restore rehearsals using the existing integration project.
- Customer email remains in Mailpit. Live delivery, human assistive technology checks, additional browser engines and operating policy for public contacts are unverified. The forms use the managed support workflow. Exposing arbitrary internal workflows, uploads and custom domains is outside this delivery.

## December 17, 2026 - Public pages and support content

- Added Product, Solutions, Pricing, Documentation and Contact. The pricing inquiry carries team size and request volume to the contact form. Mailpit captures messages. No prices or service commitments were invented.
- Portal administrators can publish categorized articles, configure conditional questions, update their name, footer and logo, and verify hostnames. Shared SilicaUI components handle the public forms, search, disclosures, choices, upload controls and cards. The managed request workflow retains the original responses and file access checks. See [ADR-013](../00-governance/ADR-013-PUBLIC-CONTENT.md).
- Delivery lab now has five sample guides, optional form questions and a delivery-lab.localhost preview. Edge confirmed that both addresses expose the same content and that the same customer can verify on the new host and access three existing tickets.
- The complete acceptance run passed strict TypeScript, 115 of 115 tests, the five-page marketing walkthrough, customer and staff workflows, all 19 navigation destinations, signed integration scenarios and both recovery rehearsals. Tests compared downloaded files in both directions, denied unrelated customers, enforced closed-ticket permissions and confirmed that private drafts stay hidden. Separate editor checks exercised rejection of a missing TXT record, alias activation and removal, content removal and unpublishing.
- Tested desktop and mobile widths in Edge. No live public DNS routing, certificate issuance or external mail delivery was performed. Additional browser engines and manual assistive technology checks remain open.

## December 17, 2026 - Platform coverage review

The [December 17 platform review](PLATFORM-REVIEW-2026-12-17.md) compares the documented platform with source, migration 055, the previous acceptance run and read-only database checks. Six of 18 Delivery lab catalog services lacked at least one ownership or review field. Check publication readiness and fallback routing first. This documentation review made no application or data changes.

## December 17, 2026 - Service operations through migration 060

[Service operations](SERVICE-OPERATIONS-060.md) tracks the seven workstreams and their boundaries. [ADR-014](../00-governance/ADR-014-ROUTING-AND-RECOVERY.md) records the proposed defaults. [Operator procedures](OPERATOR-RUNBOOKS.md) cover triage, review, attachments, portal route changes and target reconciliation.

- Added service readiness, queue fallback, team and versioned portal routes, signed shared replies, linked follow-ups, blocked fulfillment review and manager decisions for unanswered requests. Added service targets, file controls, queue health and staging diagnostics. New controls use SilicaUI.
- In an Edge test with two open tickets, sending while a team claim was pending reached the previous test ticket. The details and assigned list now become inert during the switch. The regression delays the claim, verifies focus is blocked, sends on the claimed ticket and checks both histories after the admin removes the routes.
- The complete `npm run test:acceptance` passed strict TypeScript, 119 of 119 tests with zero skipped, the SilicaUI check, all four Edge roles, public and customer pages, signed integration simulations and both restore rehearsals. The run included independent retention and download restrictions, sole provider suspension and no-response closure. Six frontend assets on port 4310 matched the tested stack. All 18 page checks passed across 390 and 1440 pixels.
- Delivery lab kept 277 executions including 31 waiting. No legacy owner assignments or service targets were inferred. Next address missing service metadata and connection checks, child-level failure decisions and cross-surface privacy rules. Broader calendar support, malware scanning, selective activation, real provider qualification, manual assistive technology checks and other browser engines remain open.

## December 18, 2026 - Service controls and recovery through migration 061

See [operations and remaining gaps](OPERATIONS-061.md) and [proposed policies](../00-governance/ADR-015-SERVICE-CONTROLS.md).

- Added audited custom field restrictions, nested route and assignee checks, a worker directory preflight, service catalog repair with stale-preview rejection, deadlines by priority, blocked child review, a restricted file queue, optional local clamd checks and controlled access to isolated staged databases. The new user controls use SilicaUI.
- Repaired six incomplete Delivery lab services under the worker identity. The second preview had zero changes. All 18 entries had owner, hours and review information. All 31 waiting runs retained their published version. Total execution count stayed at 277.
- The full `npm run test:acceptance` passed strict TypeScript, 126 tests with no skips, the shared SilicaUI control check, four signed-in Edge roles, 19 permitted destinations, signed source simulations, public pages, portal and both restore rehearsals. The new stage test separately verified single-use activation with a matching Better Auth account, denied an invalid approval and refused unresolved identities. A delayed receipt retry rejected a stale family decision and completed sibling work was preserved.
- Selected marketing, custom record, portal, team and manager scenarios passed in Chrome, Firefox and WebKit. WebKit exposed a download name compatibility issue, fixed with a sanitized fallback. The provider scenario passed after waiting for the shared message panel to load. Firefox theme scans bring the relevant page forward and settle the palette before scanning. [Responsive checks](../../scripts/browser-responsive.mjs) passed for nine routes at two widths across all four browsers, 72 checks in total.
- The scanner protocol used a simulated socket. The Delivery lab worker had no directory credentials configured. The next dependencies are a managed scan engine, reviewed sensitivity and retention policies, more complex recovery decisions, approved identity mappings for migration and real organizational sandboxes for provider verification. No live traffic or customer deliveries were switched.

## December 18, 2026 - Portal drafts and manager operations through migration 062

See the [operations guide](OPERATIONS-062.md) and [proposed decisions](../00-governance/ADR-016-INTAKE-AND-RECOVERY.md).

- Added verified customer drafts, explicit publication of extra service questions, ticket filters and recovery of drafts in isolated archives. A held draft response now checks that a customer signing back in never sees a blank form before the saved answers arrive.
- Added manager previews for capacity-aware team assignment, deadline and requester reply reports with queue links, and a reviewed retry of a specific blocked receipt. Replayed decisions preserve the delivery ID. Successful siblings stay complete. The new controls use SilicaUI.
- After a host restart the full `npm run test:acceptance` passed from start to finish. Strict TypeScript and all 129 tests passed with zero skipped, including the shared control check, tenant isolation, stale revisions, authorization, archive staging and upgrades. Edge exercised all 19 permitted sidebar destinations across four accounts, keyboard and mobile checks, public pages, customer intake, signed simulations, the combined workflow and both restore rehearsals.
- Portal and team walkthroughs also passed in Chrome, Firefox and WebKit. A concurrent Chrome session lookup failed once and did not reproduce on isolated reruns. A Firefox follow-up click exposed timing around message confirmation. Confirmation now appears beside Send and the walkthrough waits for it. The responsive check passed at 390 and 1440 pixels on nine routes in all four browsers. Six served files matched the acceptance stack.
- Delivery lab retained 277 runs, including 31 waiting, and its three existing portal topics. Its two team allocations total 19 slots. No service targets were assigned to existing services without an agreed policy. Deadline reports need new work after targets are configured.
- Remaining work includes draft expiry, sensitive answer handling and disposal, more complex calendars, failure and compensation semantics for other step types, migration reconciliation and device testing. Live third-party work is deferred.

## December 18, 2026 - Service operations through migration 067

See the [walkthrough and remaining work](OPERATIONS-067.md) and [proposed decisions](../00-governance/ADR-017-SERVICE-OPERATIONS.md).

- Added split shifts, recurring exceptions, date overrides and opt-in pauses for service resolution. The service clock keeps first response separate, uses remaining working time and preserves prior breaches.
- Added portal draft lifetimes and cleanup, restricted intake answers, and administrator disposal of individual unheld files after closure. Version comparisons show restricted questions and calendar changes. The new controls use SilicaUI.
- Distinguished reviewed closure outcomes across history, filters and reports. Added comparisons of selected work, files, drafts and visibility records to isolated recovery. A changed hold and a discarded draft both blocked the older stage in the archive test.
- The first full run identified an outdated version comparison assertion. Extended it to verify default hours, a Saturday shift and a date closure. A fresh `npm run test:acceptance` passed strict TypeScript, 135 tests with zero skipped, all 19 permitted sidebar destinations across four Edge accounts, keyboard, mobile, light and dark accessibility checks, public pages, account recovery, portal flows, signed simulations, combined workflows and both restore rehearsals.
- Portal and team scenarios also passed in Chrome, Firefox and WebKit. Nine public routes passed at 390 and 1440 pixels across all four browsers, 72 checks in total. Six served files matched the acceptance project.
- Delivery lab retained 277 runs including 31 waiting. Its three-topic portal remains enabled without draft expiry. File removal was exercised on synthetic cases only. Live integrations, cross-organization identity mapping, broader retention, multi-calendar service agreements, further compensation cases, physical devices and manual assistive technology checks remain open.

## December 18, 2026 - Service controls through migration 069

See [service operations](OPERATIONS-069.md) and [ADR-018](../00-governance/ADR-018-SERVICE-CONTROLS.md).

- Manager recovery now covers an individual blocked child launch or receipt and all eligible blocked branches in one reviewed family. Tests cover failed launch generations, rollback of stale decisions, retry identity, authorization, successful siblings and parent completion.
- A published team step can require all listed skills. Staffing, queue visibility, notification eligibility, manual assignment and dispatch respect that requirement. Managers can review skills with allocation history. New controls use SilicaUI.
- Administrators can preview and confirm cleanup of aged private workspace drafts and closed files in bounded batches. Verified opt-in behavior, revision conflicts, tenant isolation, replay, hold and quarantine exclusions, consent and preservation of newer drafts. No cleanup was run on Delivery lab.
- Service agreements pin independent calendars for first response and resolution. Priority settings can count every hour. Reports select the earliest outstanding target even when resolution is due first.
- One mobile browser scan stalled. The walkthrough now brings the page forward, finishes transitions and bounds the scan. A WebKit run hit the Better Auth rate limit when opening history. The workspace retries a short session lookup once and offers a manual retry on failure. Sign-in protections remain enabled.
- The expanded `npm run test:acceptance` passed strict TypeScript and all 141 tests with no skips, four signed-in roles across 19 sidebar destinations, 320-pixel layouts, theme and accessibility scans, keyboard checks, account and portal flows, signed fixtures and both restore rehearsals. The recovered clone verified the session and task outcome 26 seconds after quiescing began. The source request remained waiting.
- Chrome, Firefox and WebKit passed supplementary portal and team scenarios. WebKit passed on rerun after the session change. All 72 responsive checks passed on nine routes at 390 and 1440 pixels across four browsers. Six served assets matched. Delivery lab retained 277 runs, including 31 waiting, and its three portal topics.
- Remaining boundaries include provider-specific compensation, credential expiry and schedules, multiple calendars within one target, message and backup retention, live integration verification, physical devices and manual assistive technology review.

## December 18, 2026 - Staffing and retention through migration 072

See [the operating guide](OPERATIONS-072.md), [operator procedure](INTEGRATIONS-AND-RECOVERY.md#managed-workspace-backups) and [ADR-019](../00-governance/ADR-019-STAFFING-AND-RETENTION.md).

- Providers can have separate shift windows, days off and time-zone-aware skill dates on each team. Managers can review shift coverage, expiring credentials and current capacity. A shift boundary preserves work in progress. Loss of a required skill blocks completion and the worker returns the task to its team.
- Closed conversations support holds and reviewed batch removal of shared messages, private handoff notes and clarification text. Existing attachment holds also protect conversations. A staged recovery detects changes to these records.
- Managed workspace backups support capture, checksum verification, a minimum protected set, individual holds, cancellation, policy-versioned approval and operator removal. The private volume is only mounted for the tools profile. No background deletion was enabled.
- Strict TypeScript and all 144 automated tests passed with no skips. The full acceptance walkthrough passed across four Edge accounts and 19 permitted sidebar destinations, both themes, keyboard, 320-pixel layout and automated accessibility checks, account recovery, marketing, portal, signed fixtures and combined work flows. Chrome, Firefox and WebKit passed the supplementary staffing, requeue, renewal, conversation and backup scenarios.
- Both restore rehearsals passed. The first clone verified its task outcome after 21.3 seconds and the managed backup matched the restored inventory. Cleanup left tools-profile resources behind. After adding that profile to teardown, both restore checks passed again, the clone verified the outcome after 27.3 seconds and the temporary volume and image were removed. Each source request stayed waiting.
- The application on port 4310 serves migration 072. All 72 responsive route checks passed and six served files matched the acceptance build. Delivery lab retained 277 runs, 31 waiting, three portal topics, zero workspace retention policies and zero cleanup batches.
- Next operational decisions include the archive capture cadence, off-host storage and any registry integration for qualification checks. Review remaining third-party reversals, calendars that change during a single target, physical devices and manual assistive technology separately.

## December 18, 2026 - Regional coverage and manager voting through migration 076

[Walkthrough](OPERATIONS-076.md) / [Proposed decision](../00-governance/ADR-020-SERVICE-COVERAGE-AND-VOTING.md) / [Operator procedure](INTEGRATIONS-AND-RECOVERY.md#scheduled-capture)

- FR-005 and FR-008. Named-manager steps support two unanimous approvals, a two-of-three majority or three unanimous approvals. The builder simulation takes individual votes. Runtime votes share a locked task and deadline, with assignment revisions, replay protection, independent voters, eligibility checks on coverage and delegation, and an administrative repair path. The browser created a draft, simulated a split decision, published it and verified the final requester outcome.
- FR-008 and service reporting. A response or resolution target can use up to four desk calendars with distinct local exceptions. The database merges overlapping windows, including during pause calculations. Weekly shifts can rotate over two to four weeks. The manager planner checks one selected local time for up to 90 dates with skills, minimum slots and a gap filter.
- Governance and recovery. An optional workspace capture cadence accepts 6, 12, 24 or 168 hours. A separate operator checks due work and reports failures. Concurrent scheduled checks create one copy. Cleanup remains independent. The automated tests exercise the one-shot check, competing operators and a failed capture followed by recovery. Continuous host uptime and off-site replication remain operational dependencies.
- The first upgrade check caught a constraint affecting ordinary provider tasks. Restricting that check to configured votes restored compatibility. A sign-up transition stalled during a shared browser run. The account form now enters the session-validated workspace directly after successful authentication. A simulated 429 on the account page verifies one bounded read retry without replaying a signup.
- A fresh npm run test:acceptance passed strict TypeScript, 149 tests with none skipped, the SilicaUI guard, all 19 permitted sidebar destinations across four accounts, both themes, 320-pixel accessibility and layout checks, account recovery, public pages and portal, signed fixtures, combined workflows and both restore rehearsals. The source API responded in 12.8 seconds. The recovered session and completed task were verified in 23.3 seconds from the start of quiescing. The restored managed archive matched its inventory and checksum. The original request remained waiting.
- Chrome, Firefox and WebKit also passed supplementary voting, staffing, retention and scheduled capture checks before the account transition change. All 72 responsive checks passed on the final build across the four browsers and six served app files matched the test stack. Delivery lab kept 277 requests, 31 waiting and three portal topics. No managed copies, retention policies or cleanup batches were introduced there.
- Boundaries include a workspace-wide manager voting pool, scheduled capacity without workload prediction, external qualification registries, off-host backup replication, real provider reversals, physical device testing and manual assistive technology checks. The new policies are optional and existing definitions retain their previous behavior.

## December 18, 2026 - Designated approval groups and demand planning through migration 078

- [Operating guide](OPERATIONS-078.md) and [proposed ADR-021](../00-governance/ADR-021-APPROVAL-GROUPS-AND-FORECASTS.md). The shared app and operator image were refreshed through migration 078. Existing policies and published assignments remain unchanged.
- Designers can create and retire groups, preview dependencies, choose a group in the workflow builder and map it when importing. Open decisions use current membership. Group changes preserve votes and repair assignments without broadening eligibility. Tests cover excluded requesters, suspension, delegated and temporary coverage, manager repair, stale revisions, shortages and explicit destination mapping.
- Managers can project 7, 14, 28 or 90 days using queue history, transfers, credential dates, shifts and open work. They can model workload changes, compare with the baseline, save private assumptions and export every date. The SilicaUI forms reuse shared reporting, chart and saved-view components.
- An early archive comparison with the worker running detected changing work. The archive test now advances queued fixture work before capture. It verifies group and private planning changes independently block stale activation and the original settings restore correctly.
- A fresh `npm run test:acceptance` passed 155 tests with no skips, strict TypeScript, the SilicaUI guard, all 19 permitted destinations across four accounts, keyboard and 320px layout checks, light and dark scans, marketing, account and portal flows, signed fixtures, combined workflows and both restore rehearsals. From the start of quiescing, the source API responded in 20.6 seconds and the clone verified the recovered session and task outcome in 29.5 seconds. The managed backup matched its inventory and checksum.
- Supplemental Edge, Chrome, Firefox and WebKit checks passed for voting, fallback, dispatch and forecasts. An independent calculation matched all 112 daily rows across the four exports. Expanded group and forecast panels passed Edge accessibility scans and a 90-day empty-team scenario. All 72 public route checks passed and six served app assets matched the acceptance project.
- The read-only Delivery lab check found 277 runs, 31 waiting, three portal topics and two managers. The team recorded 52 arrivals over 56 dates and four open tasks. The 14-day UTC baseline projects 13 arrivals. The check introduced no workflow, group or role changes.
- Remaining limits include shared capacity across teams, approximate shift sampling, configurable effort assumptions, external provider verification, physical devices and manual assistive technology checks. Validate forecast error against observed volumes and task effort before using results to change staffing.

## December 18, 2026 - Shared workload and equipment custody through migration 080

See the [operating guide](OPERATIONS-080.md) and [proposed ADR-022](../00-governance/ADR-022-SHARED-WORK-AND-CUSTODY.md).

- Designers can set per-provider concurrency limits across teams and daily planning budgets. Claims, reassignment and dispatch enforce the optional shared limit. Managers can hold back individual proposals and review why work could not be placed. Dispatch can move a proposal to preserve a specialist for a later task.
- Actual shift boundaries, overnight work, local dates, daylight saving transitions and credential dates govern the forecast. Overlap is shared between desks. Providers can correct active minutes for their current assignment. Managers can review measurement coverage and apply mean, median or 90th percentile handling time. Forecast exports include shared hours.
- Equipment now supports optional return dates, borrower reminders and extension requests, independent manager review, overdue and due-soon filters, withdrawal when a return is requested, borrower return history and downloadable text receipts. Loan actions are tenant scoped. The migration preserves outstanding loans.
- The walkthrough caught a stale claim control after completion and an interaction before a notification finished routing. The provider queue now refreshes on completion and release. The navigation test verifies the request before editing it. A read-only Delivery lab check found a fractional rounding residue and unnecessary query compilation. The corrected 7, 14, 28 and 90-day reports showed zero reserved hours. The final read-only measurements took 7 to 12 ms on this sample. No latency guarantee is implied.
- Final `npm run test:acceptance` passed 162 tests with no skips, strict TypeScript, the SilicaUI guard, browser flows across four roles and 19 destinations in Edge, keyboard, light and dark checks, forced colors and 320px layouts, account recovery, public and tenant portal journeys, signed fixtures and both restore procedures. The source responded in 12.9 seconds and the clone verified the recovered session and task outcome in 21.1 seconds from quiescing. Managed backup inventory and checksum matched. Workspace transfer also recovered provider limits, handling minutes and a pending extension that could be approved independently of the source.
- Edge, Chrome, Firefox and WebKit passed supplemental workload and equipment journeys including download and inspection of receipts, plus 72 responsive public route checks. Six served assets matched the acceptance build. Independent arithmetic matched the eight browser CSVs across 168 projected dates. Delivery lab retains 277 requests, 31 waiting, two undated loans and three portal topics. No entries or limits were seeded.
- Remaining validation includes physical devices, manual assistive technology, workload calibration using representative time entries, larger shared rosters and independent external provider sandboxes. Forecasting assumes equal overlap and may count the same work across overlapping skill filters. Reminders are in-app. The next policy decisions concern effort retention and any off-platform reminder delivery.

## December 18, 2026 - Internal service guidance and intake (081)

- [Operating guide](OPERATIONS-081.md) and [proposed ADR-023](../00-governance/ADR-023-SERVICE-UPDATES.md). Managers can publish incidents, maintenance and guides. Eligible requesters can follow, acknowledge changes, rate the current version, search guidance, inspect it during intake and track the service on submitted requests. Suggested-service handoff preserves the private original and opens a separate draft atomically.
- The complete npm run test:acceptance passed 165 tests, zero skipped, strict TypeScript, the SilicaUI guard, upgrade and workspace transfer, the four Edge roles and 19 destinations, keyboard, both themes, forced colors, narrow layouts, account recovery, marketing, tenant support, signed fixtures and both restore rehearsals. The managed backup matched its inventory and checksum. The source API responded 13.3 seconds after quiescing began. The clone verified session and task recovery at 21.2 seconds from the same point.
- Edge, Chrome, Firefox and WebKit completed the new journey through publication, private draft recovery, review, submission, progress, changes, maintenance, search and withdrawal. The 320px walkthrough caught a clipped review action. The corrected action fits its card, which the walkthrough now checks independently from page width. Aggregate checks on the four latest completed synthetic workspaces matched 20 publication revisions, 16 responses, 36 role-appropriate audit entries with ID-only causes, four preserved drafts and four separate service submissions.
- All 72 responsive route checks passed on port 4310. Six assets matched the acceptance build. Delivery lab retains 277 requests, 31 waiting, three portal topics and two undated loans. No test alerts were added there.
- Internal updates follow current catalog eligibility. Current guidance histories and feedback have no automatic purge schedule. Publication history is loaded together for a workspace when the manager panel opens. Large publication volumes, automatic retention policy, physical devices, manual assistive technology and external provider qualification remain open. Requested service actions remain independent of public knowledge publication.

## December 18, 2026 - Request experience and draft activity (082 to 084)

- [Operating guide](OPERATIONS-084.md) and [proposed ADR-024](../00-governance/ADR-024-REQUEST-EXPERIENCE.md). The same SilicaUI survey serves closed workspace requests and verified customer tickets. Owners may change or remove their scores. Managers can compare response time, open work, rework, linked follow-ups, satisfaction and ease by service, topic, channel and opening period. The export omits personal identifiers. Draft search, status filters and aggregate draft activity cover the intake side.
- The initial focused run exposed old membership fixtures without a workspace row. The shared fixture now creates a workspace. Chrome caught a filter partially covered by sticky navigation and the initial manager query counting only the manager's own saved drafts. A fixed database projection now checks manager membership and exposes totals alone. The test separately verifies that the manager cannot read another requester's draft.
- The final npm run test:acceptance passed all 168 tests with zero skips, strict TypeScript, the SilicaUI guard, workspace transfer including a saved rating and draft counts, four Chrome roles and 19 destinations, keyboard and theme checks, 320px layouts, account recovery, marketing, portal surveys, workflow operations, signed fixtures and both restore rehearsals. The source API responded after 12.7 seconds. The recovered session and task were verified on the clone 21.1 seconds from the same start. The managed backup matched the inventory and checksum.
- Chrome alone ran the walkthrough and 18 public route checks. Six served assets matched. Independent calculations verified the CSV against three completed tasks, one waiting request, three current responses and one private draft. Delivery lab retained 277 requests, 31 waiting, three portal topics and no test ratings. At verification the 7, 14, 30 and 90 day windows contained 16, 65, 108 and 260 top-level starts.
- The score threshold of three distinct respondents is a proposed reporting default. Existing drafts count toward current inventory, while daily counters begin with migration 083. Inactivity does not establish abandonment. Ratings and daily counters have no scheduled purge. Physical devices, manual assistive technology and live provider sandboxes remain separate verification work.

## 2026-12-18 Sparx AKS release r084-01

[ADR-025](../00-governance/ADR-025-SPARX.md) records the target. [Release procedure and rollback](../../deploy/README.md) includes the operator checks. [Shared release](https://github.com/wizeworksllc/wize-infrastructure/actions/runs/50425459916), CI and CodeQL succeeded for f6fc7c8. A separate Terraform apply added 15 resources, changed zero and removed zero. The follow-up plan and live ingress diff were clean.

- Runtime digest sha256:36549361924b3c365936f939e87975e953334eb456f2994b62ae1b1c24cb1c37
- Migration digest sha256:4c7cab47f3c040dc0876dd2f95a6659acde99a65cbb11cf943cdad706d0a139a
- PostgreSQL 18 migrated through 084. Owner access was removed from the namespace after the Job. Runtime role separation, TLS, two-workspace isolation and default role assignment passed with rollback. Two API replicas are spread across nodes. One worker is ready.
- Chrome reached the nine deployed public and account pages over a loopback-only tunnel. Anonymous access to the workspace API returned 401. The deployed API refused a foreign origin, a non-existent account and a one-character password. Contact submission returned 503 with no delivery configured.
- Public release remains conditional on replacing the parked apex records and verifying TLS for both names. Real mail, external effects, attachment scanning, managed restore rehearsal and alerts remain outstanding. No Entra activation or test tenant transfer.

Release acceptance passed with 168 tests, zero failures and zero skips, strict TypeScript checks, the Chrome-only four-role walkthrough, signed integration fixtures and both Docker restore rehearsals. The cloned stack verified the managed backup checksum, session, pending task and idempotent receipt. The source remained unchanged by the recovered task. These tests used separate development fixtures. The public DNS and managed Azure recovery checks are independent.

## 2026-12-18 Cloudflare cutover

The [ingress correction](https://github.com/wizeworksllc/wize-infrastructure/commit/41f01ea591a64c7c8581bbd81335dd2085bd90ed) selects HTTP-01 for both NounIQ names. Cloudflare terminates TLS before Caddy, so TLS-ALPN validation previously failed. [Release](https://github.com/wizeworksllc/wize-infrastructure/actions/runs/50427416465), CI and CodeQL passed. Both origin certificates were verified. Both permanent Caddy replicas became ready and the temporary bridge was removed.

The public release check passed with independent DNS. Both Cloudflare IPv4 addresses and a fresh Chrome profile with secure DNS passed. HTTP upgrades to HTTPS, www preserves paths and queries when redirecting to the apex, and anonymous workspace API access is denied. Chrome loaded the public and account pages and the API session and workspace assets. Probes are hidden at the edge. Windows applications with the default resolver still received old parking addresses for the apex during verification. No system DNS configuration was changed. These checks created no production accounts or submissions. Mail and other previously documented service limits remain.

## 2026-12-18 · Responsive workspace and support journeys

The shared SilicaUI shell now collapses navigation on phones. Request entry starts with a type and keeps record discovery and service search together. Providers can switch queues and return from a task with their filter intact. Managers open on approvals and can link to individual queues and reports. The editor gives the ordered steps, library and inspector separate space on small displays. Administration offers searchable groups, service policy impact and portal sections. Public support prioritizes ticket actions and the account flow explains signup and setup.

**Verification.** The complete `npm run test:acceptance` command passed in the isolated Compose project with `PLAYWRIGHT_CHANNEL=chrome`. All 168 database and application tests passed with zero skipped. Type checking, four-role browser journeys, 19 permitted navigation destinations, mobile layout and accessibility checks, signed integration fixtures and both restore rehearsals passed. The restored clone verified the session and task outcome 22.8 seconds after quiescing began. Focused checks also exercised mobile type switching with a linked asset and draft notes, approval coverage after reload, table and card views during a loan review, policy preview and service lookup, and editing a step on a phone.

**Persona review.** Chrome at 360 × 800, 768 × 1024, 1366 × 768 and 1920 × 1080 covered 106 selected views and two appearance preferences. Public and support pages stayed light. The lower of design and ease determined each device score. The 18 core pages rose from 6.3 to 7.1 out of 10. Across all 424 page and device pairs, 200 improved and 224 stayed level, moving the mean from 6.2 to 6.9. No capture had document-level horizontal overflow.

**Limits and next work.** These are simulated personas, seeded records and Chrome viewports. Unvisited states, physical devices, live connectors and real-user task completion remain unmeasured. Next, shorten People and team setup on phones and clarify the first action in Deliveries and Email. Keep the comparison evidence outside version control. This review made no release changes.

## 2026-12-19 · The redesign

Every page now follows the 58 approved [boards](../03-experience/designs). [ADR-026](../00-governance/ADR-026-REDESIGN.md) records the choices, and [the new screens](OPERATIONS-086.md) lists old and new names. Migration 085 adds an index for the last activity of a person. Migration 086 hides a support topic that is off. Sign in, permissions, audit and the workflow engine did not change.

**Verification.** The complete `npm run test:acceptance` command passed with Chrome. All 196 tests passed with zero skipped. Type checking, the browser checks of all four roles, the accessibility scans in light and dark, the 320 pixel layouts, the signed integration fixtures and both restore rehearsals passed. The clone verified the recovered session and task 31.2 seconds after the stop began. A separate check of 92 pages at several widths found no sideways scroll and no accessibility problem, also with the text at 200%. On port 4310 the local data stayed the same: 366 requests, 51 workspaces and 2,645 events before and after. 38 page checks passed there, and six assets match the tested build.

**What the checks found.** The browser checks were translated to the new screens, and no check was removed. They found lost features, which are back: skills in the trial of a workflow, file links in a saved draft, the history of a loan, and the reason of a declined request. The editor asked to leave with unsaved changes right after a save. That is repaired. Connected systems got the new words for people in their timeline. They have their earlier words again.

**Limits and next work.** This build is only on this computer. It was not pushed or deployed. Nobody outside the project has tried it. Physical phones, a real screen reader, live connectors and real mail are not tested. Before customers use it, a lawyer must read the rule pages, the company needs a working mailbox, and a person must answer requests to copy or delete data.

## 2026-12-19 · Legal pages and the automated release

[ADR-027](../00-governance/ADR-027-LEGAL-PAGES.md) covers the legal pages, the yes to the terms at signup, and the tools to copy and delete personal data. [ADR-028](../00-governance/ADR-028-AUTOMATED-RELEASE.md) covers the release from GitHub.

**Verification.** The complete `npm run test:acceptance` command passed on the merged code with Chrome. All 200 tests passed. The Azure plan for the release identity adds 6 resources, changes 0 and removes 0. The cluster accepts the runtime file in a server dry run. The release workflow has not run yet.

**Limits and next work.** nouniq.com still runs r084-01. The contact form has no mail in production. The list before the public pages go live is open in the [release guide](../../deploy/README.md).

**What GitHub found.** The first run on Linux stopped at a phone page that was too wide. The app asked for the Inter font and did not send it, so only computers with Inter saw the approved design. The app now serves Inter from `src/fonts`, with its license. The button that was too long now says "Give it back".

The full command then passed on GitHub. A later run stopped at the pages of a list: two fast clicks on "Older" moved one page, because the second click counted from the old page. Seven lists had this fault. They now count from the page that the person asked for, and the check slows down page 2 so that it finds the fault each time.

The next run on GitHub found a second fault of this kind. In the workflow builder, a timer moved the cursor into a new step. When a person opened the next "Add a step" menu at that moment, the menu closed. The timer is gone: the menu now gives the cursor to the new step when it closes, and leaves it alone when the person is already in the next menu. With the move held until the next menu was open, the old code closed that menu 16 of 16 times and the new code 0 of 16 times.

## 2026-12-20 · The first automated release, and a complete website

**First automated release.** The merge of pull request 2 released commit 8c7f184 to nouniq.com without a step by hand. [Run 50608431331](https://github.com/wizeworksllc/nouniq/actions/runs/50608431331) passed in about four minutes, with tag `r1-1-8c7f184c`. Going back with `rollback` is not tried yet.

**The website.** [ADR-029](../00-governance/ADR-029-WEBSITE.md) adds 14 pages: eight about the product, four about teams, `/fit` and `/moving`. The front page, Product, Your team, Price, Guides, Talk to us and Who we are are fuller. There are 24 guides. The [rules for words and pictures](../06-brand/SITE-COPY.md) are new, and a test checks the words.

**What was wrong before.** The front page showed a rule with an amount of money. NounIQ compares choices, words and dates, so it now shows a rule with a choice. The menu for phones and the new lists in the menu had faults in the first try. The browser check found them, and it now opens both, with the mouse and with the keyboard.

**Verification.** The complete `npm run test:acceptance` command passed with Chrome. All 202 tests passed with zero skipped.

**Limits and next work.** The contact form has no mail in production, so “Ask for our price” ends with an error there. Nobody outside the project has read the new pages. The pictures show the app of this day and need new ones when a screen changes.

## 2026-12-20 · Each support page gets its own host

[ADR-030](../00-governance/ADR-030-SUPPORT-ZONE.md) moves each support page from `nouniq.com/support/<name>` to `<name>.nouniq.support`. `NOUNIQ_SUPPORT_DOMAIN` turns it on. The old path sends a 308 redirect to the new host. The code emails, the notice emails and the settings page show the new address. A new page cannot take a name that the zone keeps, such as `www`.

**Verification.** The test image passed the type check and the build. All 204 tests passed. The new [test](../../test/portal-address.test.ts) checks the order of addresses, the redirect, the page on its own host, and the refusal of other hosts, deeper names and kept names.

**Production.** The owner bought `nouniq.support` and added it to Cloudflare. wize-infrastructure pull request 28 added the apex and wildcard records and the Caddy block. Before NounIQ set the zone, `https://nouniq.support/` answered 308 to `nouniq.com/support`, and a page host passed the Cloudflare TLS handshake and reached NounIQ (403, because the zone was off). Production now sets `NOUNIQ_SUPPORT_DOMAIN=nouniq.support` for the API and the worker.

**Limits and next work.** The browser walkthrough did not run with the zone on. The Caddy certificate is from Caddy's own CA, so the zone uses the Cloudflare SSL mode Full and not Full (strict).

## 2026-12-20 · A company's own address

[ADR-031](../00-governance/ADR-031-OWN-ADDRESS.md) replaces the TXT record box with a guide. The admin types a name such as `help.company.com`. NounIQ shows the DNS provider and one CNAME record. A company on Cloudflare can paste a key, and NounIQ adds the record. The worker waits for the record, asks the edge for the certificate and connects the name to the page. Migration 087 adds `kernel.portal_addresses` and the `address` worker queue.

**Verification.** The test image passed the type check and the build. All 210 tests passed. [own-address.test.ts](../../test/own-address.test.ts) covers the name rules, the provider lookup, the Cloudflare calls, "Do it for me", the lease, the states, the 3 days, the removal, the audit events, the admin role and the second workspace. The upgrade test applies 087.

**Limits and next work.** The browser walkthrough now uses the guide. It runs in CI, not on this computer. Production stays closed until NounIQ has a Cloudflare token and zone id, and wize-infrastructure turns on `nouniq_custom_hostnames_enabled`. NounIQ does not email the admin when an address is live or stuck. More DNS providers can get "Do it for me" later.

## 2026-12-20 · Guide videos, and version numbers that count

**Guide videos.** [ADR-030](../00-governance/ADR-030-GUIDE-VIDEOS.md) adds a video for each of the 24 guides. `node scripts/guide-videos.mjs <guide id>` records one with ItsaDemo on a new made-up company. Each video opens on a card with the title of the guide and one line from `demos/intros.mjs`, and ends on a card with `nouniq.com/docs`. The sign-in is cut out after the first card. A guide page shows a picture first and loads YouTube only when a person presses play. `/privacy` and `/cookies` say this. The 24 videos are on the WizeWorks YouTube channel, posted through RocketEase without an alert to subscribers. Their ids are in `src/ui/site-guides.ts`.

**Version numbers.** Before, the number of a version was the number of the draft save that became it, so each autosave made the next number jump. Migration `088-version-numbers.sql` adds `kernel.versions.number`, which counts the versions of a workflow: 1, 2, 3. Old versions get their number in the order that they went live. The key of a version stays the same, so runs, pins, packages and events do not change. Screens, the history and the reports show the number.

**Fixes found while recording.** Things that a person keeps are not on the shelf. Your team says how many jobs a person has next to the hours that are due today. A team list with only team limits says so. A confirmed answer to “Does it work?” shows in the history of the request.

**Known faults not fixed here.** The colors in the support page settings do not change the preview. The box for requests to keep in backups needs the full id, not the short number that the request page shows.

## 2026-12-21 · One email template

[ADR-033](../00-governance/ADR-033-EMAIL-TEMPLATE.md) gives every email the layout that the owner picked: design D. Notices, the customer notices of a support page, the support code, the password reset and the contact form now send an HTML part and a plain text part. Each has the logo, the team, an icon for the type of email, a card with the facts, one button and "More help". The mail claim now carries the workspace name and the support page title.

**Verification.** The type check passed. All 221 tests passed in the test image. [email.test.ts](../../test/email.test.ts) checks every notice subject and link, the order of the help links, escaping of typed words, unsafe links, the code in one piece, no sales pages in customer email, the reset link in both parts, that each picture exists, and that Resend gets the HTML part. `node scripts/email-preview.ts <folder>` wrote all ten emails, and they were checked in Chrome.

**Limits and next work.** The browser walkthroughs read the plain part of the code, reset, contact and portal emails; they run in CI. Nobody has checked the emails in Outlook on Windows or in Gmail on a phone yet. The help link for a workflow designer goes to Guides.

## 2026-12-21 · An email when the own address is live or stuck

When the worker settles an own address as live or stuck ([ADR-031](../00-governance/ADR-031-OWN-ADDRESS.md)), each admin (`designer`) of the workspace gets one email in the same transaction as the audit event. Migration `089-address-mail.sql` lets a row in `kernel.mail` have no request, but only for `portal.address_live` and `portal.address_stuck`. So the email uses the same queue, lease, retries, "Choose your emails" and the admin email list. The mail claim reads the address from the event. If the address is no longer in that state, for example after **Try again**, the email is not sent. The stuck email says why.

**Verification.** The type check passed. All 223 tests passed in the test image. [own-address.test.ts](../../test/own-address.test.ts) checks one email per admin, the address and the reason in the claim, no second email for a used lease, no email after the state changed, and that other mail still needs a request. [email.test.ts](../../test/email.test.ts) checks the words and links. The upgrade test applies 089.

**Earlier faults.** The two faults named under "Guide videos" (the color of the preview, and the full id in the backup box) were fixed in commit 86289da. The browser walkthrough checks the preview color.

**Limits and next work.** The email does not show in the in-app news list, because that list follows requests. "Do it for me" still works only for Cloudflare.

## 2026-12-21 · Launch readiness: heartbeat, status, rollback and personal data

[ADR-034](../00-governance/ADR-034-LAUNCH-OPERATIONS.md) has the reasons. `/api/status` now also says if the worker is awake, and the page `/status` shows it. The worker has a liveness check. Each version spreads its two web pods. A rollback by hand runs the database, API and public checks. `deploy/Personal-Data.ps1` copies or deletes the data of a person or a workspace in production.

**Verification.** The type check passed. All 229 tests passed in the test image with the worker stopped. In a local stack, `/api/status` said `works: false` after the worker stopped, while `/readyz` stayed 200, and after five seconds with a frozen database. It said `works: true` again after each repair. Copy, export and delete worked on a separate database with an owner that is not a superuser, as in Azure. Kubernetes accepted the new files in a server dry run.

**In production, 2026-12-21.** The release passed, and the two web pods run on two computers. The alerts exist, and both cities get a good answer. We ran `rollback` two times: from the release of 1ac06506 back to a727cd9d, and forward again. Each run took about 35 seconds and passed the database, API and public checks. We asked the site about once a second during the test. All 76 answers were 200, and the slowest took 0.21 seconds. Migration 091 stayed in place, and the version before it passed the checks with it.

**Backup and alert, 2026-12-21.** A restore from the Azure backup to a separate server took 8 minutes. All 79 tables were there, with the same row security and logins. The only difference was one event from after the restore point. The test server is deleted. The first test alerts fired, but no email arrived.

**Alert email, 2026-12-21.** There were two causes. The Google group refused mail from outside, so Azure's verification email bounced, and Azure sends nothing to an address that is not verified. After that, the group held Azure's emails as suspected spam. Both settings are fixed for support@nouniq.com and legal@nouniq.com, and Azure shows the address as verified. The next test alert reached the inbox. An outside email to legal@nouniq.com arrived too, but in the spam folder. [Runbook 18](OPERATOR-RUNBOOKS.md) has the steps.

**Limits and next work.** `Personal-Data.ps1 copy-account` worked in production for the account of the owner. Its delete actions and `copy-workspace` are rehearsed on a test database only. Open: the switch to a restored server and the copyright agent on `/terms#copyright`. The database has no standby.

## 2026-12-21 · A person changes the email of the account

[ADR-036](../00-governance/ADR-036-EMAIL-CHANGE.md) has the reasons. The You page has a new Email row. The account page has the new steps, and four new emails use the template of ADR-033. Migration `092-email-change.sql` adds `auth.email_change` and a trigger that writes `membership.email_changed` in the history of each workspace of that person, in the same transaction as the change. The release script now makes the account tables before the kernel migrations.

**Verification.** The type check passed. All 236 tests passed in the test image. [email-change.test.ts](../../test/email-change.test.ts) checks the password, the code, five tries, the time limits, a code in another browser, a taken address, a reserved old address, two changes in a row by a thief, two undo clicks at the same moment, a forged link, a wrong origin, and an email that did not go out the first time. [browser-email-change.mjs](../../scripts/browser-email-change.mjs) walks through all screens with an accessibility check. The release script ran two times on a separate database with an owner that is not a superuser, as in Azure. After that, the account role changed an address, and the history line was there.

**Limits and next work.** Somebody who still reads the old mailbox can take the account back for 7 days, also a former employer. The next section adds the proof at sign-up and the list of allowed addresses.

## 2026-12-21 · A code for a new account, and a list of allowed email addresses

[ADR-037](../00-governance/ADR-037-EMAIL-LIST.md) has the reasons. The sign-up page asks for a code from the inbox before the account exists. Settings has a new page, "Whose email fits". The invite card can make a code for one other address. The join page says which addresses fit, and an account from before types one code. Migration `093-email-domains.sql` adds `kernel.email_rules`, the address of an invitation and `auth.email_proof`. The older join function uses the new one, so an older version cannot go around a list.

**Verification.** The type check passed. All 244 tests passed in the test image. [email-domains.test.ts](../../test/email-domains.test.ts) checks the code, five tries, one use, the time limit, an address that has an account, a longer address, two changes of the list at once, a code for one person, a person in two workspaces, the way back, the administrator role, the second workspace, and a stack without email. [browser-email-domains.mjs](../../scripts/browser-email-domains.mjs) walks through all screens, wide and on a phone, with an accessibility check. The older walks for the account, the email change, access, voting and service notes passed with the new sign-up. The release script ran two times on a separate database with an owner that is not a superuser, as in Azure. There, the list stopped an address that did not fit.

**Limits and next work.** The other browser walks and the restore rehearsal run in CI, not on this computer. The guide video "Create a workspace" was made before the code, so it does not show that step. ItsaDemo cannot read an email yet. The administrators get no message when somebody joins.

## 2026-12-21 · An AI agent works on tickets

[ADR-038](../00-governance/ADR-038-AGENTS.md) has the reasons, and [Connect an AI agent](../05-integrations/AGENTS.md) has the steps. Migration `094-agents.sql` adds the role `agent`, `kernel.agent_drafts` and `auth.agent_grant`. Better Auth adds its OAuth tables. "What is stuck" shows the drafts first. "Who can do what" makes a code for an agent and stops a connection. The account page has the question of an app that wants to connect.

**Verification.** The type check passed. All 255 tests passed in the test image. [agents.test.ts](../../test/agents.test.ts) tries eleven ways around the manager, a second role in both directions, another workspace, an old step, an old owner, two managers at the same moment, and the same call two times. [agent-oauth.test.ts](../../test/agent-oauth.test.ts) uses the official MCP client: discovery, both ways to name an app, refresh, a repeated refresh, a used code, a wrong secret, a forged request, a no, two sign-ins at once, the second workspace, a stopped connection, access taken away, and a new password. It works one ticket to the end. [browser-agents.mjs](../../scripts/browser-agents.mjs) does the same in a real browser, wide and on a phone, with an accessibility check. The release script ran two times on a separate database with an owner that is not a superuser, as in Azure, and the agent tests passed there too.

**Limits and next work.** Nothing wakes an agent. The owner looks at ways to do that. An agent cannot open files. The other browser walks and the restore rehearsal run in CI. The next dependency is the route `mcp.nouniq.com` in wize-infrastructure: it must be live before this release.

## 2026-12-21 · An AI agent opens the files of its ticket

The first real ticket had its problem in a picture, and the agent could see only the name. The new tool `open_file` gives a picture, a PDF or a text file to the agent. It uses the rules of a person who does the work: only the open ticket of this agent, no blocked file, the file check, and a line in the history. The consent page says it now. No migration.

**Verification.** The type check and all 256 tests passed in the test image, and the browser walk for agents passed. The new test in [agent-oauth.test.ts](../../test/agent-oauth.test.ts) opens each kind of file with the official MCP client. It also tries a blocked file, a file of another ticket, an unknown file, a file check that does not answer, and a ticket that has a new owner.

**Limits and next work.** An agent cannot add a file. A file for an agent can have 3.5 MB at most. The next section adds the test of that limit.

## 2026-12-21 · Files up to 10 MB

The pages promised files up to 10 MB, but the database refused files over 2 MB. Migration `095-file-size.sql` raises that limit. It only allows more, so the version before this one works with it too. When an employee asks for something, all files go to the server in one message of 14 MB, which is about 10 MB of files. The file picker says that now and checks it first. A customer sends files one at a time, so each of those can have 10 MB.

**Verification.** The type check and all 256 tests passed in the test image. The tests send a file of exactly 10 MB both ways a customer can add one, read it back, refuse one byte more, and refuse a file over 3.5 MB for an agent.

**Limits and next work.** An employee can add more files after the request is sent, one at a time.

## 2026-12-21 · An AI agent adds files to its drafts

The first ticket needed a picture of the finished page, and the agent could send only words. The new tool `attach_file` gives an address for one picture, PDF or text file. The computer of the agent sends the file there, and `draft_message` adds it to a draft. The manager sees it with the words. **Send it** gives it to the person who asked, and every other answer removes it. Migration `096-agent-files.sql` adds `kernel.agent_files`, and the worker removes old files. It only adds, so the version before this one works with it.

**Verification.** The type check and all 257 tests passed in the test image, and the browser walk for agents passed. The new test in [agent-oauth.test.ts](../../test/agent-oauth.test.ts) uses the official MCP client. It tries a wrong name, wrong bytes, a wrong, old and used address, a PDF with a script, one byte over 10 MB, another ticket, another workspace, an old step, a new owner and more than ten files. Before the manager says yes, the person who asked, another worker and the agent itself cannot open the file.

**Limits and next work.** An agent app that cannot send a file from its computer cannot use this. A report at the end of a ticket has no files.

## 2026-12-22 · People, invites by email and one page standard

An administrator can invite people by email from **People**. The page shows everybody at the company, also people without an account, with search, filters and pages. It can add, change, import and delete people without an account. **Audit log** is a table with filters for the date, person, action and area. The other tables have the search, filters and pages that they missed, and seven names are clearer now. Migrations `097-email-invites.sql` and `098-people.sql` only add. See [ADR-039](../00-governance/ADR-039-PEOPLE-AND-INVITES.md) and [ADR-040](../00-governance/ADR-040-PAGE-STANDARDS.md).

**Verification.** The type check and all 263 tests passed in the test image. [people.test.ts](../../test/people.test.ts) covers a link for another address, an old, used and canceled link, a mail server that is down, two people who become one only with a proof, wrong roles, another workspace, and the limits of the database itself. [browser-people.mjs](../../scripts/browser-people.mjs) walks through all of it on a wide screen and a phone, with the accessibility check. The other browser checks ran on two separate stacks.

**Limits and next work.** Requests for another person, news by email and new guide videos came later, see below.

One sidebar now has the pages of all roles of a person, with **Settings** at the bottom, and **Directory** has **Processes** beside People, Places and Things. **Places** and **Processes** are tables, and the forms to add, change or import a place or a thing open in a side panel. **Team queue**, **Your team**, **On loan**, **All requests** and **Email** have search, filters and numbered pages. The server counts and searches places, loans, requests and emails, and a page after the end gives the last page. No migration and no change of access. See [ADR-041](../00-governance/ADR-041-SIDEBAR.md).

**Verification.** The type check, all 264 tests and every browser check passed on two separate stacks. The new test covers search, filters, a page after the end and access for places and requests. The browser checks open every page of the owner menu on a wide screen and on a phone, in light and dark, with the accessibility check.

**Limits and next work.** The guide videos with the new menu came later, see below.

## 2026-12-22 · Requests for another person

Everybody with an account can ask for something for another person, from **Ask** or from the page of that person. The manager of the person who needs it decides, loans are in their name, and nobody says yes to what they asked for or need. A person without an account gets news by email, with a link to one page for that one request. There they can answer, say if it works, and stop the emails. Migration `099-requests-for-others.sql` adds columns, one table and one trigger, and replaces the function that joins a person. See [ADR-042](../00-governance/ADR-042-REQUESTS-FOR-OTHERS.md).

**Verification.** The type check and all 269 tests passed in the test image. [for-others.test.ts](../../test/for-others.test.ts) covers the approval, the loan, a wrong, old and stopped link, another workspace, and what the search shows. [browser-for-others.mjs](../../scripts/browser-for-others.mjs) walks from the box to the email and the answer on a wide screen and a phone, with the accessibility check.

**Limits.** Messages from a worker go only to people with an account. Anybody who has the email can answer for the person.

**Guide videos.** 20 of the 24 guides have a new video with the new menu and the new names. The other four guides do not show the menu, so their videos stay. The new ones are public on the WizeWorks channel, without a message to subscribers. YouTube cannot replace a video, so the old ones stay there until a person hides them. "Create a workspace" says that a code comes by email, but it does not show it, because ItsaDemo cannot read an email yet.
