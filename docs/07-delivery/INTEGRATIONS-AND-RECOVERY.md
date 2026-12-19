# Integrations and recovery

For triage, see the [queue snapshot and eight operator runbooks](OPERATOR-RUNBOOKS.md).

## Software access in Microsoft Entra ID

Better Auth handles sign-in to NounIQ. The Entra workflow step grants direct group membership to a mapped directory user. An administrator links the user under **Administration → Microsoft Entra identities**. In Workflows, add **Grant Entra group access**, enter the group object ID, choose a fallback provider and publish. Put **Manager approval** before the grant when a decision is required.

The worker reads an operator-managed file named by `NOUNIQ_ENTRA_CONFIG_FILE` when Compose includes `-f compose.yaml -f dev/compose.entra.yaml`. Place the file outside the project. Restrict it to the operator and worker account. Keys in the top-level object are NounIQ workspace UUIDs. A workspace entry contains `directoryId`, `clientId`, `clientSecret` and `groups`, an array of permitted Entra group object IDs. The API and the browser receive the member mapping, never that file. Rotation takes effect on a subsequent job. Use a dedicated test tenant and supported standard group for the first tenant acceptance test. An Entra administrator must grant the appropriate application permission for managing group members.

Each execution stores the target group and member object IDs. The worker obtains a client-credentials token, checks direct membership, adds the existing user when needed and reads membership again. Transient errors retry with the same target. Authorization failures, missing configuration and exhausted retries open a provider task. Completing that task records human fulfillment. An automatic confirmation records a separately identifiable directory verification. The directory paging limit is 50 pages of 999 members per check. [Application credentials](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-client-creds-grant-flow) · [Add a group member](https://learn.microsoft.com/en-us/graph/api/group-post-members?view=graph-rest-1.0) · [Read group membership](https://learn.microsoft.com/en-us/graph/api/group-list-members?view=graph-rest-1.0)

Administration → Microsoft Entra identities → Directory dispatch shows queued work, in-flight attempts, verified completions and manual fallbacks for that workspace. An administrator can pause new attempts with a reason, rotate or review the worker configuration, then resume. A leased attempt may still finish. Requests that have yet to dispatch stay queued and tell the requester that directory verification is paused. Configuration credentials remain on the worker.

In the workflow builder, choose **Test run → Test external and related work outcomes** to rehearse paused dispatch, missing requester identity, denied directory permission, unconfirmed membership, or a transient error followed by verification. The trace shows when an administrator must resume dispatch and when a provider must verify the result. These choices operate on the draft simulation.

Administration loads the Entra mapping for the selected workspace member. If another administrator saved changes, reload the current mapping and review it before saving again. Viewing an existing mapping and opening a page of equipment custody history each leave an audit record. Repeated reads of the same snapshot by the same administrator share a record within the audit window.

In **My work**, the fallback provider checks actual access before choosing **Access verified**. If licensing, funding, eligibility or service availability prevents fulfillment, the provider can close the request with a predefined message. This records `provisioning.unavailable` and stops downstream success steps. Check the external directory independently after an ambiguous result. Closing a request cannot remove a prior external grant.

## Approval coverage and expiry

In **Reports**, a manager can schedule another manager to handle approvals for a time range. The scheduling reason is private to its author in the coverage interface. A separate explanation entered when deciding an approval appears on the request. Keep private information out of that explanation.

The worker reconciles pending assignments when coverage starts and ends, including after downtime. Ending coverage returns outstanding decisions to the original manager if still eligible. Review unrouted approvals in Reports if that manager has lost access. Completed decisions stand. An expired covering manager loses decision authority before the worker restores the original assignment.

A deadline normally alerts managers and keeps the approval open. With automatic decline enabled on the published version, the deadline closes the approval without a human decision. The worker records `approval.timed_out` and the requester sees the configured outcome. Late decisions cannot override expiry. Subscribers can select this event and `provisioning.unavailable` separately. [Proposed policy](../00-governance/ADR-008-APPROVAL-COVERAGE.md)

## Signed request and monitoring intake

Read the [OpenAPI contract](../../src/source-api.openapi.json) from `GET /api/v1/openapi.json`. A signed `POST /api/v1/sources/{source}/service` with `{}` returns the eligible pinned form, including required fields, choices and visibility conditions. This discovery command accepts no workspace, actor or workflow overrides. The remaining request-source operations are `requests`, `events`, `signals` and `status` under the same path. Add `dev/compose.inbound.yaml` as a Compose overlay. Set `NOUNIQ_INBOUND_CONFIG_FILE` to an operator-managed file keyed by source name. Configure each request source with a workspace `tenant`, the `actor` of a dedicated requester, a published `definition` and `version`, and a random 32-byte `secret` encoded as 64 hexadecimal characters. Optional `signals` lists the signal names this source may deliver. Generate independent secrets for each source and environment.

Node 24 adapters can import [the source client](../../src/source-client.ts). It uses Node’s built-in HTTP client and crypto library. Configure the source name and key in the adapter process. The same sender supports request and mail operations according to the permissions assigned to that source.

```ts
import {createSourceClient} from './source-client.ts';

const send = createSourceClient({
  origin: process.env.NOUNIQ_ORIGIN!,
  source: 'monitor',
  secret: process.env.NOUNIQ_SOURCE_SECRET!,
  keyId: process.env.NOUNIQ_SOURCE_KEY_ID
});
const response = await send('requests', {eventId: 'sensor-42', answers: {q1: 'Lobby monitor', q2: 'Temperature alert'}});
if (!response.ok) throw new Error('NounIQ returned HTTP ' + response.status);
const {run} = await response.json();
```

Use the same upstream event ID and body for a retry. The client returns the HTTP response, including `Retry-After` on a rate limit, and accepts an optional `AbortSignal` as its third argument. Delivery and retry decisions stay with the adapter. [Client tests](../../test/source-client.test.ts) · [Monitoring and mail walkthrough](../../scripts/browser-source.mjs)

The source sends `Content-Type: application/json`, `X-NounIQ-Timestamp` in whole Unix seconds, and `X-NounIQ-Signature` as lowercase hexadecimal HMAC-SHA256. Decode the key from hex. Sign the timestamp, a newline, `POST`, a newline, the exact path, a newline, and the original UTF-8 body bytes. The timestamp window is five minutes. Each command rechecks the requester's workspace role. Remove the source entry to disconnect it.

- **Create** sends `{"eventId":"incident-42","answers":{}}`. Provide any required answers for the pinned publication. Keep the event ID stable when resending. The same request and input return the original run. Conflicting input receives a conflict.
- **Diagnostics** can accompany creation as `diagnosticUrl`. Configure `diagnosticOrigins` on the request source with exact HTTPS origins. The link must use an approved origin, with no username, password, query or fragment. Retries must supply the same link. The assigned provider and workspace managers can open it under **View handoff**. NounIQ stores the link separately from the audit trail.
- **Signal** sends `{"eventId":"incident-42","node":"resolution","signal":"Resolved"}`. The step ID and name must match the original publication. Early signals for an existing request are stored until that step. Duplicate signals advance it once. A source can opt into `holdEarlySignals: true` for recovery events that arrive before alert creation. A valid signal for its pinned workflow receives HTTP 202 with `state: awaiting_request` and an expiry. The gateway can retry the same event without extending the expiry. The worker discards unpaired signals after 24 hours. Each source can hold up to 256. Creating the request or linking the event to an open request attaches the matching signal under its original requester, source and version. The current signal allowlist still applies. Status becomes available once the request exists.
- **Status** sends `{"eventId":"incident-42"}`. The response contains the request ID, state and outcome for that source and requester.

The **Monitoring incident** starter supplies the service form, responder task and `resolution` step. Publish it with a responder and allow the signal `Resolved` in the source configuration. A monitoring system creates a request with the monitor name in `q1` and symptoms in `q2`. A recovery signal received during investigation waits for the responder to finish. [Independent source acceptance test](../../test/inbound.test.ts)

On an externally started workflow with a signal step, the assigned responder can use **My work → Report a possible false alarm**. Explain the issue in terms the requester can see. Keep private information in the handoff. The provider cannot complete the task while the report is under review. In **Reports → Withdrawal reviews**, the manager can keep the request open or confirm the false alarm after reviewing work already performed. The latter returns a cancelled status with the outcome **Closed as a false alarm**. A repeated submission returns the original request. A new late recovery signal cannot reopen it. [Browser test](../../scripts/browser-source.mjs)

A request source with `timeline: true` can read requester-visible progress using a signed POST to `/api/v1/sources/{source}/timeline`. Submit the original or linked `eventId`. Each page contains up to 50 events in order, `more`, and a string `next` cursor. Submit that cursor as `after` to continue or poll for later activity. The response uses the requester portal's labels and public updates. Provider notes, diagnostics, evidence, attachments and the internal audit log stay private.

## Account password recovery

Signed-in users can open their profile, choose **Change password**, and supply their current password. Other device sessions are revoked. Enable email recovery by adding the Compose overlay `dev/compose.recovery-mail.yaml` and setting `NOUNIQ_RECOVERY_MAIL_FILE` to a private JSON file. Supply `host`, `port`, `secure` and `from`, plus `user` and `password` when the relay requires authentication. An implicit TLS relay uses `secure: true`. A STARTTLS relay uses `secure: false` and the client requires TLS. The API reads the settings from a read-only mount. Restart the API to load a new configuration.

Use a private organization mailbox relay for real accounts. The included `dev/recovery-mail.example.test.json` sends only to the Docker Mailpit service, whose catch-all inbox is suitable for generated test identities. The base Compose application leaves reset delivery disabled until a relay is configured. Recovery links and credentials stay out of logs. [Better Auth password recovery](https://better-auth.com/docs/authentication/email-password) · [Browser verification](../../scripts/browser-account.mjs)

## Incoming email and replies

A trusted mail gateway submits `POST /api/v1/sources/{source}/mail` using the same signature. Configure a separate source with `kind` set to `mail`, its `tenant`, a `secret`, the destination `mailbox` and a `senders` object mapping verified lowercase email addresses to NounIQ requester actor IDs. The gateway is responsible for authenticating the sender before signing the envelope. A public mail header alone provides insufficient identity assurance. Workspace membership is checked on every delivery.

The envelope contains `messageId`, `from`, `to`, `authenticated`, `automatic`, `subject` and plain-text `body`. Optional `files` use the standard intake attachment format of `id`, `name` and base64 `data`. Use stable attachment IDs on retries. Automatic messages are ignored. Initial mail creates a request for manager assignment. A reply supplies the original question email’s `inReplyTo` value, including angle brackets. The requester, notification and clarification must match. A mismatched thread receives an error. Duplicate mail returns the original request. Replies and their files commit together.

Set `NOUNIQ_REPLY_ADDRESS` in the Compose environment to a mailbox delivered to the gateway. The worker includes the question text and the reply address on the outgoing clarification. The included Compose setup captures SMTP in Mailpit. A real mailbox still needs a delivery adapter and site-specific sender authentication.

### Gateway-held messages

Configure `reviewActor` on the mail source with a designated workspace requester to enable review. Configure `requestsPerMinute` to bound traffic on that source. The gateway retains the original while NounIQ records a review ID, hashed message ID, source and reason. A failed sender check, missing mapping, mismatched reply or unsupported attachment returns a review receipt. Administration → Email lists held messages with the ID a gateway operator can look up. Administrators can request a retry or dismiss the message and record their reason.

The gateway signs `POST /api/v1/sources/{source}/mail-status` with `{"messageId":"the-original-id"}`. When the status is `retry`, redeliver the corrected envelope with the same message ID. NounIQ verifies the sender, thread and attachments again. A successful delivery atomically records the resulting request or reply and moves the review to `received`. A dismissed envelope cannot create a new request on replay. Automatic responses remain suppressible. Without a review identity, the gateway continues to receive direct rejection for unresolved messages. [Mail intake regression](../../test/email-intake.test.ts)

### Workflow notification delivery

The worker sends notification mail to the Compose capture mailbox by default. To use an approved SMTP server, mount a worker-only settings file with `dev/compose.notification-mail.yaml` and `NOUNIQ_NOTIFICATION_MAIL_FILE`. Its keys are `host`, `port`, `secure`, `from` and optional paired `user` and `password`. Non-capture servers require implicit TLS or STARTTLS. Notification and account recovery transports can use different credentials. The notification Message-ID remains stable across SMTP attempts.

For delivery feedback, add `deliveryActor` to a signed mail source. This actor needs the workspace administrator role. Send a normalized signed POST to `/api/v1/sources/{source}/mail-delivery` with the original notification `messageId`, a stable gateway `eventId`, `status` and an enhanced delivery `code`. For example, the gateway can report `bounced` with `5.1.1`, `delayed` with `4.2.1` or `delivered` with `2.0.0`. The gateway supplies these fields from its authenticated delivery feed. No raw email body or recipient address is needed.

Administration → Email shows SMTP acceptance separately from the recipient outcome. Filter by bounce, delay, delivery or conflicting terminal reports and expand the most recent reports for the gateway and codes. Repeated events are idempotent. A delayed report received after a terminal report preserves the terminal outcome. Conflicting terminal reports remain visible for investigation. An authenticated delivery report also settles a lost SMTP acknowledgement so the worker can stop retrying.

## Outbound webhooks

Under **Administration → Outbound webhooks**, subscribe a published workflow and selected events to a named connection. Configure the worker with `dev/compose.webhook.yaml` and `NOUNIQ_WEBHOOK_CONFIG_FILE`. The JSON shape is `{ "workspace-uuid": { "connection-name": { "url": "https://receiver.example/events", "secret": "64-hex-characters" } } }`. Use an operator-approved HTTPS URL and a different signing key from inbound intake.

For rotation, set `keys` on the connection to an array of one to eight entries. Each entry has a unique `id`, a hex `secret` and UTC `from` and `until` timestamps ending in `Z`. Install the new key on the receiver before its start time. The worker selects the active key with the latest start time and uses the lexicographically greatest ID to break ties. The start is inclusive and the end is exclusive. With named keys, the receiver reads `X-NounIQ-Key-Id` and verifies the signature over the key ID, a newline, and the existing signed message. Overlap trust on the receiver during the handoff. An invalid key set or a gap blocks the delivery for administrator recovery. Editing the mounted configuration takes effect at the next delivery attempt.

Every payload has an `id`, schema `version`, event name, workspace, request ID, workflow, workflow version, step and event time. The receiver verifies the HMAC over timestamp, newline, delivery ID, newline and exact body bytes. The timestamp and signature use the same header names as intake. `Idempotency-Key` is the delivery ID. The receiver should persist this ID with its action before returning HTTP 2xx. Retries and operator replay use the same ID. A receiver timeout, throttling or server error is retried. Other HTTP failures and exhausted retries appear in Administration. After correcting a connection, use **Retry webhook**. Pausing a subscription stops new event capture and new claims. A request already sent may still finish.

## Reviewing duplicate requests

In **Reports → Duplicate requests**, choose **Review duplicate requests**. Find the report by its title or request ID, choose **Mark as duplicate**, then find the primary report. Searching for an existing duplicate also offers its primary report. Enter the reason and save. Follow the primary link to see the reports grouped under it.

To correct a decision, open the linked report and choose **Change primary request** or **Clear duplicate link**. If another manager changed the link, use **Reload review**, check the latest decision, then submit the change. A manager can move each member of a group before making its former primary a duplicate itself.

Every report retains its assignments, service deadlines, requester updates and resolution. Managers can read the review reason. The administrator’s execution history records which reports changed. The access audit records who viewed a review or a page of search results without copying private titles or reasons into that audit entry. Requesters continue to see their own report and progress.

## Following up on an unanswered question

In **My work**, the assigned provider can send one reminder for each pending question or resolution proposal. A reply to an ordinary reminder follows the same conversation as the original email. A resolution still needs a decision in the portal.

If a provider can proceed without the answer, **Withdraw question** closes an ordinary question and resumes its paused deadline. The requester can see the withdrawal and a stale response cannot replace it. This never supplies an answer on the requester's behalf. The action is unavailable for a resolution proposal. If mail has already left the worker it may still arrive. The portal shows the current state.

**Requests → Waiting for me** includes open questions from related departments. Follow the link marked **Reply needed**. Answering the last question clears the parent from this filter. Unanswered questions on cancelled branches no longer require action. [Conversation tests](../../test/clarifications.test.ts) and [onboarding exceptions](../../scripts/browser-onboarding-exceptions.mjs)

## Confirming a resolution

In the builder a provider task can require the requester to confirm completion. The Report an issue template turns this on. Test run can simulate both acceptance and the need for more work. Older workflow publications keep their original rules.

The provider chooses **Request resolution confirmation** in My work and describes the proposed fix. From the request detail, the original requester can confirm that it worked or describe what still needs work. After a negative response, the task stays with its assigned provider and needs a new proposal and a positive decision. The portal records the proposal and both outcomes in request progress. Ordinary clarification replies cannot approve a resolution. Configured deadline and escalation rules continue to apply.

## Withdrawing a request after work has been performed

In My requests the requester can ask for withdrawal and explain the reason. In Reports a manager reviews the workflow family and sees which actions have completed, which deliveries have an uncertain result and which actions are in flight. Refresh the review after an in-flight action settles. For each effect that needs verification, choose a provider and give private instructions before accepting the withdrawal.

The assigned provider opens the follow-up from My work. The task identifies the original step and any receipt or directory identifiers needed for verification. Record whether the effect was reversed, retained or absent, with evidence. Managers can open verification evidence in Withdrawal follow-up history. Opening the evidence records the manager and time in the audit log. The original requester sees the reported disposition and pending status. Closing the request itself issues no external revocation.

## Scheduled and related work

In **Administration → Scheduled requests**, select an eligible service, provide its intake answers and choose a first start, then choose a single occurrence or a repeat interval. Change next start can move a pending occurrence. A one-time start closes its schedule when the worker commits the request. The completed request remains in its usual workspace history. Starts use the creator's requester identity and pinned version. The worker stores UTC instants. The interval is elapsed minutes. An outage covering multiple occurrences produces one catch-up request and advances to the next scheduled boundary. Changed eligibility blocks the schedule for review. Pause and resume preserve completed runs.

In Workflows, **Run workflows** starts up to eight pinned child publications at a step. Required inputs map by question ID. The parent waits for all children and propagates a decline. Publication limits the call tree to eight levels and 64 child calls. A changed dependency can block dispatch. The administrator can retry from History after correcting the cause. **Wait for time** persists a wake time. **Wait for signal** accepts operator confirmation or an authorized source signal. **Notify requester** adds a progress entry and queues a notification.

Provider task deadlines can pause while waiting for a requester. Each publication pins the pause policy, time zone and up to 50 excluded holiday dates on a weekday calendar. Replying through the portal or signed mail resumes the remaining working time. Already overdue tasks continue to escalate. Reports shows median and 90th-percentile assignment duration and the number of timed steps completed before their deadline.

Managers can adjust a live workflow delay under Reports → Waiting on systems. Choose **Reschedule workflow timer**, enter the new local time and record a reason. The adjustment applies to that specific run and step, including a waiting child. The requester sees the new time. The audit entry retains the original time, the change and the manager's reason. Concurrent changes require a fresh review.

## Equipment issue and return

Open New Request → Equipment or asset. The requester can identify a specific item or describe equipment they need. When the manager assigns the request, the provider sees Equipment handoff on the task in My work. Select an inventory item and record issue when custody changes. The requester can see the issue on the request and under Assets → Equipment issued to me. Administration → Equipment and locations shows the custody history for a selected asset.

From Assets → Equipment issued to me the borrower can submit a return request for that loan or open the existing request. The assigned provider must record the return before closing a dedicated return request. A provider can also record a return when handling another equipment request for that borrower. An item can have one active borrower. For a withdrawal, the manager can assign a return against the exact outstanding loan. Recording the return makes the item available again and allows the provider to attest to reversal.

## Importing equipment and locations

Open **Administration → Import equipment and locations**. Download the example JSON and replace its two sample records. A file accepts up to 200 entries. Each entry identifies equipment or a place by its kind and reference. Set the title and archive flag. Use a workspace member ID for records visible to that requester or null for shared records. The import form lists member IDs.

Choosing a file previews the number of additions and identical records already present. **Import records** rechecks the file and saves the batch in one transaction. A conflicting reference, duplicate entry or unknown custodian identifies the offending row. Correct the file and preview it again. An identical retry preserves record IDs and audit history.

## Portability and restoration

**Workflows → Import or export a workflow** exports a published graph and its pinned dependencies as `nouniq.workflow.v2` JSON. Import validates the graph and creates a new draft. To create a separate draft, choose an unused destination name. A newer trusted standalone package can update its earlier import after a preview. Review people, team, directory and child-workflow references in the destination before publishing. **Administration → Audit history** can export the displayed page of up to 50 events as JSON and records the export.

Run the rehearsal against the synthetic `nouniq-integration-check` Compose project. The database-only rehearsal uses a separate temporary database. The browser rehearsal creates a test account and a workflow, briefly stops that test stack, copies PostgreSQL, auth signing, Mailpit and receipt storage to a new Compose project, then restarts the source. It verifies the restored session, email and receipt, completes the restored task and confirms that the source request is still waiting. The destination uses localhost ports 4331 and 4336. Operator-mounted source, SMTP, connector and workflow trust files have a separate backup lifecycle. Restore the approved files and Compose overlays before resuming their integrations or accepting new package imports. [PostgreSQL rehearsal](../../scripts/rehearse-postgres-restore.sh) · [Browser restore rehearsal](../../scripts/browser-restore.mjs)

### Transferring one workspace to a restricted staging database

Run the operator CLI in the Compose `dev` image with a private volume mounted for the archive. `node scripts/workspace-archive.ts export WORKSPACE_UUID /transfer/workspace.gz` takes a repeatable-read snapshot and prints table counts and a SHA-256 digest. The output file must be new. It contains private request data, notes, attachment bytes, directory mappings and audit history. Use access-controlled encrypted storage and share the expected digest over a trusted channel. The gzip format provides compression.

Use `node scripts/workspace-archive.ts stage /transfer/workspace.gz SHA256` at the receiving installation. The operator connection needs permission to create a database. The command creates a fresh database, checks the schema and digest, enforces tenant identity and foreign keys, and restores workflow pins, historical event IDs, files, outboxes and open tasks. It prints the new database name and restored counts. The application and worker roles cannot connect there. The original workspace can continue running during export.

This staging operation supports investigation and transfer rehearsal. Before a live cutover, map identities through an authorized identity system, establish the destination worker and connector credentials, quiesce the source and reconcile external deliveries and active work. Historical actor IDs remain intact. Authentication accounts, password hashes, sessions, email-capture storage, external receipts and connector secrets have independent custody. For whole-installation recovery, use the four-store restore rehearsal above.

## Transferring workflows between workspaces

In Workflows, expand **Import or export a workflow**, choose a publication and export the JSON file. A composite workflow includes its pinned child definitions and versions. Standalone exports also use v2 so the destination administrator can map assignments before import. Existing v1 files still open as drafts with their original references for review before publication. The importer checks the graph, dependency closure, size and depth before creating drafts.

For a v2 import, enter the destination name and map each referenced provider, manager, team and Entra group to a destination identity. Check directory group IDs against the destination's connector allowlist. The import creates all drafts in one transaction and uses distinct destination names for each pinned child version. The imported children are internal workflows. Review and publish the drafts in the order shown in the importer, ending with the parent. A destination name collision rolls the import back. Existing destination requests keep their publications. [Package regression](../../test/workflow-package.test.ts)

### Signed workflow packages

To sign exports or require trusted imports, mount a private policy file on the API with `dev/compose.package-trust.yaml` and `NOUNIQ_PACKAGE_TRUST_FILE`. An operator supplies the Ed25519 key pair. The source workspace needs the private signing key. Destination workspaces need the matching public key and the source workspace ID. The API reads the policy on each transfer. Its shape is shown below.

```json
{
  "source-workspace-uuid": {
    "signer": { "id": "release-1", "privateKey": "<PKCS#8 PEM private key>" }
  },
  "destination-workspace-uuid": {
    "requireSigned": true,
    "trusted": [
      { "issuer": "source-workspace-uuid", "id": "release-1", "publicKey": "<SPKI PEM public key>" }
    ]
  }
}
```

An export from the configured source wraps the complete workflow package in `nouniq.signed-workflow.v1`. The signature covers UTF-8 JSON encoding of the array `[format, issuer, keyId, content]`, including the exact inner JSON text. The signature uses base64url encoding without padding. The destination checks the issuer, key and signature before inserting any drafts. It records the verified issuer and key ID in each import audit entry. Destination administrators still map assignments and publish drafts. Removing a trusted key blocks future imports from it. Earlier verified drafts and running requests retain their revisions. Setting `requireSigned` prevents importing an unsigned copy after stripping the envelope. [Node.js signing and verification](https://nodejs.org/api/crypto.html#cryptosignalgorithm-data-key-callback)

For a newer signed workflow or bundle, select the file, map its references and enter the name of the earlier signed import. **Preview package update** compares the last mapped source, the current destination draft and the incoming publication. Independent edits combine automatically. If both sides changed the same setting, select the local or incoming value and preview again. If several versions of a child could match, choose a distinct prior destination or create a separate child. The preview lists removed dependencies that will remain available for earlier requests.

Apply the reviewed revisions to drafts, or select **Publish the reviewed revisions together**. Publication validates and writes every included revision and child pin in one transaction. A stale draft, a revoked trust key, or a failed child or parent validation leaves the previous publications available. For older imports edited before a baseline was recorded or published, the administrator chooses between the complete graphs. The source workspace and workflow name must match the original import. [Upgrade decision](../00-governance/ADR-007-PACKAGE-UPGRADES.md)

## Inbound key rotation, budgets and incident updates

A source may use a **keys** array with up to eight signing keys. Each entry has an identifier **id**, a 32-byte hexadecimal **secret**, and UTC **from** and **until** timestamps. Send the identifier as the X-NounIQ-Key-Id header. The signed bytes are the key identifier, LF, the timestamp, LF, POST, LF, the request path, LF, and the exact request body. The API rereads the configuration file on each request. During rotation, overlap two validity windows, switch the sender to the new identifier and then expire or remove the older key. Existing senders can keep the single-secret signature format while migrating. Remove the legacy secret when every sender uses named keys.

An optional **requestsPerMinute** integer limits authenticated requests for the source across its keys and API instances. PostgreSQL tracks admissions in one-minute windows. An exhausted budget returns HTTP 429 and a Retry-After value in seconds. Choose the limit for the provider's measured traffic.

Enable **relatedEvents** for a request source to attach distinct alerts to an existing open incident. POST to the source's **events** endpoint with **eventId**, **relatedTo** and a requester-visible **summary**. A repeated event with the same content returns the existing request. A conflicting replay is refused. The original event and its linked IDs can be used for status or an allowed signal. A closed incident keeps its history. A new incident requires a new root event. Keep sensitive provider diagnostics out of the summary. [Signed-source acceptance tests](../../test/inbound.test.ts)

## Recovering a team assignment or saved view

A manager can correct an explicitly triaged request under **Reports → Assignment queue**. Search by request reference and inspect the current owner. If the step offers **Change team**, choose a staffed destination, describe the work in the private handoff and send it to the queue. For fixed workflows, keep the published team and choose an eligible provider in that team. An administrator can fix missing memberships in **People**.

If an action races a claim or release, reload and review the current assignment and handoff before making a new decision. Compare the internal handoff with the `task.team_changed` and `task.queued` events. A previously delivered email may lead to an unavailable task. The current queue and the assignment revision determine who can claim it. An old email grants no authority.

Private views store search text and filter values. Protect the database backup and tenant archive accordingly. Removed views keep a revision for replay checks. A user with a stale editor should choose **Reload saved views** and review the filters before replacing them. If a team or service has changed, clear the filter and save the revised selection. A saved name never confers access to the results.

The PostgreSQL rehearsal checks that a transferred task has its handoff entry and that the restored saved-view table enforces row security. [Team and view policy](../00-governance/ADR-009-TEAM-TRIAGE-AND-VIEWS.md)

## Review and activate an isolated workspace

In the operator environment, use the database name and digest returned by the [transfer procedure](#transferring-one-workspace-to-a-restricted-staging-database). This applies to stages created with the new manifest. Older stages can be recreated from a matching export.

1. Run `node scripts/workspace-archive.ts review DATABASE SHA256`. Confirm the workspace ID and the destination with the recovery owner. Compare the digest with the separately retained original. A checksum alone does not authenticate an untrusted export.
2. Check `changed_files`, `changed_drafts`, `changed_visibility` and `changed_work`. A value of 1 means a group differs, regardless of row count. For `expired_drafts`, wait for cleanup on the source. Re-export and stage again after resolving differences. A discarded draft or a changed hold can invalidate the copy.
3. Resolve any unknown staff or customer identities, changed membership roles, missing administrator, invalid assignment, active schedule, outstanding receipt, directory action, notice or webhook before rerunning the review. The tool only accepts the same identity namespace. Reconcile on the source and stage a fresh export when the source changes. Do not edit the staged tables to evade a check.
4. For an approved isolated database, run `node scripts/workspace-archive.ts activate DATABASE SHA256 TOKEN`. The operator rechecks the preconditions and records the approval in the staging manifest. It grants `CONNECT` to `nouniq_app` only. Repeated activation is refused. This grant applies to the shared database role used for kernel access, so keep workers and public hosts disconnected.
5. Verify access, waiting tasks, workflow pins and relevant delivery history with the restricted application role. No credentials are imported. A switch of live traffic would separately require source quiescence, authentication routing, worker and integration review, a fresh comparison and rollback planning. Activation alone does not perform that switch.

## File screening

Use the optional [scanner overlay](../../dev/compose.scan.yaml) with an operator-managed local clamd socket. Set `NOUNIQ_SCAN_DIRECTORY` to the directory containing `clamd.sock`, accessible to the API container user. Include `-f compose.yaml -f dev/compose.scan.yaml` when starting the stack. Verify the container can communicate through the socket and the scanner has current signatures. Docker Desktop requires a compatible Linux socket mount. A Windows directory of regular files cannot provide this connection.

The API streams authorized downloads over the socket, outside the database transaction. A detection blocks the response. An invalid reply, timeout or unavailable socket also prevents download. Clean files undergo a second access check. Administrators can see the configured mode and review blocked files or holds under **Attachment controls**. A scanner denial applies to the download. Use the manual quarantine control for a persistent restriction. Without this overlay the existing upload checks and explicit quarantine controls remain in effect. No live engine is bundled.

## Directory readiness

Run `node scripts/directory-check.ts WORKSPACE_UUID` in the worker service. The check reads the worker configuration, validates its shape and reports mapped requester counts, dispatch pause state, allowed groups and manual staffing for each latest published directory step. It prints no directory secrets or group IDs. It makes no network requests. Only a controlled provider test can verify token issuance, permissions and real group effects.

## Managed workspace backups

Use the same Compose project as the workspace. Replace WORKSPACE_UUID with the ID shown under **Administration > Retention controls > Review backups**. Schedule quiet periods because capture and verification take an exclusive workspace lock. The operator runs each command explicitly.

```sh
docker compose build dev
docker compose run --rm --no-deps dev node scripts/managed-backups.ts capture WORKSPACE_UUID
docker compose run --rm --no-deps dev node scripts/managed-backups.ts verify WORKSPACE_UUID
```

Capture writes an exclusive private file in the managed-backups volume and prints the ID and SHA-256 digest. Keep the digest separately. Verify reads every remaining file for the workspace. Protect the host and volume and include the volume in disaster recovery alongside PostgreSQL. A host failure can lose both. The API and workflow worker have no volume mount. Encryption at rest and off-host replication depend on the operator.

To rehearse recovery, use the existing workspace staging procedure with `/var/lib/nouniq-backups/ID.workspace.gz` and the recorded digest. Use a compatible schema. Stage in isolation and reconcile later removals before activation. Each staged database has a fresh backup inventory.

After an administrator has approved specific expired copies, an operator can permanently remove them.

```sh
docker compose run --rm --no-deps dev node scripts/managed-backups.ts prune WORKSPACE_UUID
```

The operator checks eligibility under the lock, verifies protected copies, verifies each candidate and records the start of removal before unlinking. Re-run prune to finish an interrupted removal. A missing or corrupt active file requires investigation. If a capture is interrupted before registration, reconcile the volume against the inventory before assuming every file is managed. Prune ignores unregistered files. Keep database and volume restores consistent and reconcile previous approvals before resuming cleanup.

## Scheduled capture

The frequency in **Administration > Retention controls** can be manual only, six hours, twelve hours, daily or weekly. Start an operator for each authorized workspace. Run these commands from the checkout against the same Compose project as the workspace. Replace WORKSPACE_UUID with the ID from **Review backups**.

```sh
docker compose build dev
docker compose run --rm --no-deps dev node scripts/managed-backups.ts tick WORKSPACE_UUID
docker compose run --rm --no-deps dev node scripts/managed-backups.ts serve WORKSPACE_UUID
```

The first command after the build checks once. The last command stays in the foreground and checks every five minutes. Use one mode at a time. An external scheduler can run tick periodically instead. Restart a foreground operator after reboot. Return the schedule to manual only to disable captures, then stop the process. The application does not start an operator automatically.

If no active copy exists the first check captures one. Otherwise the interval runs from the newest active copy, including manual captures. Concurrent checks serialize. A failed capture can retry on the next check. Refresh the inventory to see failed captures, missed check-ins or overdue copies. Check storage space and database availability on failure. The operator checks one tenant and never executes prune automatically. Quiesce capture before a physical restore.
