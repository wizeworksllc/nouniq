# NounIQ operator runbooks

Use these procedures for the Docker Desktop installation. Record the workspace, request or execution ID, publication version, affected step and UTC time in the incident record. Keep credentials, message bodies, personnel data and attachments out of logs. Capture the starting state before making a change. Use the permitted role in the app for remediation. Verify the result in both the execution history and the affected person's view.

## Read the workspace queues

From the checkout, use the workspace UUID in the signed-in workspace URL. Operators with Docker access can run this command in a one-off worker container. It does not start the polling loop. Use the Compose project that owns the workspace.

```powershell
docker compose -p nouniq-kernel run --rm --build --no-deps worker node scripts/queue-health.ts WORKSPACE_UUID
```

The [snapshot](../../scripts/queue-health.ts) uses a read-only database transaction, the restricted application role and the worker's workspace membership. It returns aggregates. It does not return names, issue summaries, credentials, endpoint URLs or message content. An omitted queue has no outstanding rows. Take a second snapshot after a normal processing interval to distinguish a single delayed item from a growing backlog.

| Field | Interpretation |
|---|---|
| `outstanding` | Pending rows, including intentionally paused or future work. The deadline queue tracks open, unprocessed deadlines. An already escalated task remains in human work. |
| `due` and `oldest_due_seconds` | Eligible now and seconds since the oldest eligible timestamp. Null age indicates no eligible item. A due timer does not by itself establish a service breach. |
| `paused` and `blocked` | Paused by configuration or requester wait, or blocked until intervention. A blocked item takes precedence over the pause count. |
| `leased` and `expired_leases` | A delivery worker has temporary ownership, or its acknowledgement window expired. An expired lease may also count as due. Check the receiving system before any manual resend. |
| `retries` | Queued attempts that have already been tried. Counts can overlap with due or paused. |
| `human_work` and `waiting_for_signal` | Open tasks and approvals, and runs waiting for an explicit event. Investigate these separately from worker lag. |
| `early_signals` and `current_source_usage` | Pending early events and recorded inbound usage in windows started within the past minute. These values do not count rejected calls. |
| `observed_at` and `latest_event_at` | Snapshot and latest workspace event timestamps. An idle workspace may have no recent events. This is not an uptime measurement. |

An access error requires the correct workspace and worker mapping. Never switch to the database owner to bypass the check. A database timeout needs a database operator's review. [Isolation and redaction test](../../test/queue-health.test.ts)

## 1. An execution appears stuck

1. Open **Reports**. Find the ID in the assignment, decision and system-wait lists. Check the pinned publication and most recent event in workflow history.
2. For human work, check ownership, unclaimed team work, manager routing, a paused question or a confirmation request. Reassign with instructions, correct membership or ask the responsible person to respond. A missing approver cannot be treated as approval.
3. For a system wait, check the wake time, signal, child, dispatch pause or blocked delivery. Inspect a blocked child before retrying it from history. A signal requires evidence of the underlying event.
4. Verify one transition and the new responsible person or final outcome. If state is inconsistent, preserve the history and escalate to engineering.

## 2. A repeated webhook or email appears to create more work

Compare the source, event ID, message ID and request IDs. A retry with the original identity should return the original execution. A changed body under the same identity needs reconciliation with the sender. Check related-event correlation and the thread reference. If two legitimate submissions describe the same incident, link them in **Reports → Duplicate requests**. Linking preserves both histories. Closing one requires review of its effects. Verify the original identity still resolves to one execution.

## 3. A connector is unavailable

Check the affected connection, publication, target mapping and most recent attempt. For Entra, pause dispatch in Administration while the credential owner checks the independently managed file, group and permission. Let in-flight attempts settle. Verify actual membership before confirming a grant. For a blocked webhook or receipt, reconcile delivery identity at the receiver and retry the original delivery only if warranted. Resume the connection and check subsequent history. [Integration recovery](INTEGRATIONS-AND-RECOVERY.md)

## 4. Queues grow or timers lag

Take two snapshots. Compare due counts, age, blocked records, future starts and expired leases. Check whether the API and worker are running with `docker compose -p nouniq-kernel ps`. Inspect the worker's error category and workspace ID. If a worker stopped, check database availability and the site configuration before starting it. For an unexpected scheduling burst, pause the responsible schedule in Administration. Verify the backlog drains, expired work is claimed once and the next scheduled start is correct. Never edit lease or deadline columns by hand.

In migration 051 and later, the multi-workspace worker discovers eligible workspace IDs separately for workflow transitions, mail, receipts, directory grants and webhooks. A future wait or paused connection may correctly produce no work. For a due row with no pickup, compare the configured worker actor and any single-workspace override to the intended workspace. Check for a discovery error before retrying delivery. The [discovery decision](../00-governance/ADR-010-WORKER-DISCOVERY.md) lists the eligibility checks.

## 5. Suspected unauthorized access

Preserve the UTC window, actor, affected resource IDs and audit references. Restrict disclosure to the incident owner. An authorized administrator can suspend the affected membership or revoke an unused invitation in People. For a compromised connector, pause its dispatch and coordinate key revocation with its owner. Check access denial in a fresh session and any existing session. Have the incident owner assess other workspaces and external recipients. Restore access only after the cause is resolved and the owner authorizes restoration. Escalate unexplained cross-workspace visibility immediately.

## 6. A notification did not arrive

Check the in-app notification, recipient role, current assignment, notification preference and delivery state. A deliberately suppressed notification may be correct. An SMTP acknowledgement shows handoff, while a delivery report is separate evidence. Review blocked, delayed, bounced or conflicting reports in Administration. Resolve the address or transport issue before retrying an eligible email. For a withdrawn question, direct the requester to the current conversation. Verify the delivery record and ensure there is only one actionable question.

## 7. Restore and selective recovery

Use the [recovery rehearsals](INTEGRATIONS-AND-RECOVERY.md#portability-and-restoration) on synthetic data. For a single workspace, verify the digest and stage the archive in a restricted database. Reconcile identity ownership, attachments, publication versions, task states, prior deliveries and outstanding external effects. For a complete installation check all four stores and separately managed connector files. Keep dispatch isolated until the operator has reconciled the destination. Verify a pre-existing session and finish a pending task on the clone. The original task should remain waiting. Activation of customer data and recovery objectives require separate approval.

## 8. A publication introduced an error

Use **Workflows → Published versions** to compare the affected publication with the last known good graph. Restore the earlier graph to a draft, validate and simulate both normal and unsuccessful outcomes. Check role mappings, service eligibility, external steps and dependent publications. Review impact and publish the correction. Test a new request and verify older waiting executions retain their original versions. For an older affected run, use its available recovery action or the reviewed withdrawal path. Do not rewrite its version or replay a completed external step.

## 9. A queue loses its last provider

Check **Administration > Service readiness** for routes without active providers. Open **People** and add an eligible provider to the team. For existing work already in manager triage, a manager must assign the work explicitly. Adding staff does not pull work back from another owner. Verify the new assignment in **My work** and inspect the audit trail. Review any pending publication against the new team membership.

## 10. A receipt remains uncertain

In **History**, locate the affected root workflow. Use retry only when the external action supports safe replay. Otherwise select **Review failed work**. Use a requester-safe reason. The manager opens **Withdrawal reviews**, confirms the current snapshot, assigns a provider to verify each completed or uncertain action and records a decision. An in-flight call blocks closure. If work resumes before the decision, keep the request open. Check the resulting verification tasks until the outcome is recorded.

## 11. Restrict an attachment

Open **Administration > Attachment controls** with a complete request ID. Identify the file by SHA-256, size, type and time. Block downloads to prevent future retrieval. A retention hold independently prevents row deletion. Neither action revokes a copy already downloaded. Record a non-sensitive reason for each change. Verify the fingerprint with the incident owner before releasing a blocked file. The PDF marker check cannot establish that a file is safe.

## 12. Inspect a staged workspace

Compare per-table counts and the digest with the export. Review identities requiring mapping, unfinished runs, invalid assignments, held files, quarantined files, pending directory jobs, receipts, notices and webhooks. An unresolved delivery can have reached its destination. Reconcile it with its stable reference before considering a replay. Staging neither provisions login credentials nor grants access to application roles. There is no automatic activation.

## 13. Change a public topic's route

Use **Administration > Public support portal**. Before choosing a service, verify that its first two questions mean subject and details, in that order. Verify the intended provider can receive customer information. Staff the destination before switching. The routing menu lists eligible publications by version. A new version requires a new selection. If the new service is unsuitable, choose **Manager triage** and save the portal settings. Re-test with a verified customer, claim the work in **Team queue** if applicable and send a shared message. Confirm the customer sees one copy and that older tickets remain accessible after the change. Do not put private notes in a shared message.

## 14. Review an unanswered request

The assigned provider sends a reminder from **My work**. Allow time according to the service's procedure. After a reminder, **Review no response** sends the case to a manager. In **Reports > Withdrawal reviews**, check the latest response, outstanding work and completed actions before deciding. Assign any required verification to a provider. **Keep request open** preserves the work. **Close without a reply** records the decision and ends open work. An intervening reply or withdrawal of the question supersedes the review. Refresh when the request changes. A later request for help can start a linked follow-up without repeating earlier fulfillment.

## 15. Reconcile service targets

Use **Administration > Service availability** to review the selected service's response and resolution minutes, working hours, time zone and holidays. A copied policy is independent. Save changes before starting a new test request. Under **Reports > Service targets**, choose the period covering the UTC start date, then expand the service and policy revision used at intake. Requests without a policy and cancelled or declined runs are excluded. Compare the displayed deadlines with the calendar saved at intake and the recorded provider response and completion times. The median is elapsed time. Step-level pauses do not pause the service clock. The list shows up to 25 recent misses per policy and the totals cover the whole selected period.

## 16. Somebody wants to see or delete their data

The privacy page promises an answer in 30 days. Write down the day of the question, who asked and what you did. Do not write down the data.

1. Check that the person is who they say. Send a message to the address of the account and wait for an answer from there. Never ask for an identity card.
2. Is it data in the workspace of a company, or a question on a support page? The company decides. Send the question to its administrator and tell the person.
3. Make a copy of the account, and compare the account number: `docker compose -p nouniq-kernel run --rm --no-deps dev node scripts/personal-data.ts copy-account EMAIL`. It shows the account, an old address that can still undo a change, the open sign-ins and the names of the workspaces. It shows no password and no request.
4. Delete the account with the number from the copy: `… scripts/personal-data.ts delete-account EMAIL ACCOUNT_NUMBER`. The tool stops if the person is the only administrator of a workspace. The records in a workspace stay with the company.
5. Delete a workspace only when its administrator asks in writing. First offer an export with `scripts/workspace-archive.ts export`. Then use `… scripts/personal-data.ts delete-workspace WORKSPACE_UUID "WORKSPACE NAME"`. The tool stops if a file or a message has a hold. Nobody can undo this, except with a database copy of the last 7 days.
6. Also delete the messages of this person in the mailbox of the contact form, if you do not need them for a dispute.

**In production** the database has no standing owner connection. Use `deploy/Personal-Data.ps1` for steps 3 to 5:

- `pwsh -NoProfile -File deploy/Personal-Data.ps1 copy-account -File C:\private\copy.json`
- `pwsh -NoProfile -File deploy/Personal-Data.ps1 delete-account`
- `pwsh -NoProfile -File deploy/Personal-Data.ps1 copy-workspace -File C:\private\copy.jsonl.gz`
- `pwsh -NoProfile -File deploy/Personal-Data.ps1 delete-workspace`

It asks for the address, the number and the name. It makes one pod with the owner password, runs the tool in it, and deletes the pod and the password. The answer comes only to you: the cluster copies each log to WizeLens, so personal data must never go into a log. Delete the copy from your computer after you send it. If the script stops in the middle, look for a pod or a secret with the name `nouniq-personal-data-…` and delete it.

On 2026-12-21 we rehearsed copy, export and delete on a test database with an owner that is not a superuser, as in Azure. The same day `copy-account` worked in production for the account of the owner, in 17 seconds. The pod and the password were gone after it. Nobody has run `copy-workspace` or the two delete actions in production yet.

## 17. Somebody got data who must not have it

Start with runbook 5 to stop it. Write down the time when you found it. Two clocks start then.

1. **At once:** tell each company whose workspace is in it. Say what happened, which data, about how many people, what it can mean, what we do, and what they can do. Do not wait for all answers.
2. **In 30 calendar days:** tell the people in California whose own data is in it, when we decide about that data (accounts and sign-ins). An email address together with a password counts. The police can ask us to wait. [The law](https://california.public.law/codes/civil_code_section_1798.82) says which headings the letter must have.
3. **More than 500 people in California?** Send a sample of the letter to the Attorney General of California in 15 calendar days after you told the people.
4. Other states and countries have other times. Some European offices want to know in 72 hours. Check the state of each person.
5. Call a licensed lawyer and the insurance company on the first day. This is the moment when that money is well spent.
6. Keep the logs and the history. Change the keys. Write down what you learned.

## 18. An alert says that NounIQ does not work

The alert comes from Azure to support@nouniq.com. Its name says what stopped.

**`nouniq-does-not-work`**: two cities could not get a good answer from `https://nouniq.com/api/status`.

1. Open https://nouniq.com/status. It has one line for the pages and one line for email and timed steps.
2. The page does not open: `kubectl --context aks-sparx-prod-cus -n nouniq get pods -o wide`. If the pods are fine, look at Cloudflare and Caddy.
3. The pages line is wrong: look at the database in Azure. Do not restart the pods for this. They connect again by themselves.
4. The email line is wrong: `kubectl --context aks-sparx-prod-cus -n nouniq logs deploy/nouniq-worker --tail=50`, and the same with `--previous`. No work is lost. It waits in the database.
5. Did it start after a release? Open Actions, Release, Run workflow and pick `rollback`.

**`nouniq-database-stopped`**: see step 3. For lost data, use runbook 19.

**`nouniq-database-disk`**: the disk is 80% full. Raise the size in wize-infrastructure. Azure cannot make a disk smaller again.

**`nouniq-database-credits`**: the small server is busy for too long and gets slow soon. Find the cause first. Take a larger size if it comes back.

**The alert email does not arrive, or you add an address.** Azure sends nothing to a new address until somebody clicks the link in its first email. The alert still shows as fired, and the address still shows as enabled.

1. In the Azure portal, open the action group `ag-nouniq-prod`. "Email verification" must say Verified. If it says Pending, click Resend. The link works for 30 minutes.
2. Is the address a Google group? It must take mail from outside: "Who can post" is "Anyone on the web", and "Spam message handling" is "Post suspicious messages to the group". Otherwise Google refuses the email or holds it under Pending.
3. To see what happened to an email, use Reporting, Email Log Search in the Google admin console. An alert that is not in the log was never sent.
4. Test it with a real alert. Make a temporary metric alert on the database, such as `storage_percent > 1`, with this action group. It fires after about two minutes. Delete it, and look in the inbox and in spam.

## 19. The database lost data: restore the Azure backup

Azure keeps 7 days. A restore always makes a **new** server. The old one stays as it is. In the rehearsal the new server was ready after 8 minutes.

1. Stop new writes: `kubectl --context aks-sparx-prod-cus -n nouniq scale deployment nouniq-api nouniq-worker --replicas=0`. The site is down from here on.
2. Pick the time just before the loss, in UTC. Everything after that time is gone in the new server.
3. Restore: `az postgres flexible-server restore -g rg-sparx-prod-cus --name psql-nouniq-restored-cus --source-server psql-nouniq-prod-cus --restore-time 2026-12-21T09:59:40Z`. It takes the same network, size and passwords.
4. Check it before you use it. Compare the count of each table with the old server, if that one still answers. Run `deploy/check-db.mjs` against the new server name with the two app logins.
5. Switch: the server name is in `deploy/Release.ps1`, `deploy/migrate.yaml`, `deploy/personal-data.yaml` and `scripts/migrate-release.ts`. Change all four and release. The release also starts the pods again.
6. Change the server in wize-infrastructure too, before its next release. Its alerts watch the old name.
7. Tell the companies which minutes are lost. Keep the old server until everybody agrees that nothing is missing.

**Rehearsed on 2026-12-21:** steps 2, 3 and 4. All 79 tables came back. The only difference was one event from after the restore point. Both app logins worked and the release check passed. We deleted the test server. **Not rehearsed:** steps 1, 5 and 6, because they stop the site.
