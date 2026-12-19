# NounIQ operations through migration 062

December 18, 2026

[Previous review](OPERATIONS-061.md) | [Proposed decisions](../00-governance/ADR-016-INTAKE-AND-RECOVERY.md) | [Verification log](KERNEL-MILESTONE.md)

## Publish a service and submit a ticket

1. In **Administration > Public support portal**, select a topic and a published human service. Eligible workflows have an unrestricted audience, a start with two leading text questions, human tasks and an end. The portal supplies the subject and details. The first two questions cannot be conditional.
2. Check the additional text, single-choice and date fields under **Additional service questions**. A conditional field can depend on an earlier extra question. Review the labels and choices before checking **Publish service questions** and saving. A combined maximum of twelve additional questions covers service and portal fields. Internal directory references and prefilled answers cannot be published this way. Re-select and review a replacement service version.
3. Sign in to the tenant support portal with a test email. Start a topic and use **Save draft** before completing all required answers. Saving creates no request, assignment or service deadline. Sign out and sign in with the same address. Use **My tickets > Resume draft**, attach any files and submit. **Discard draft** requires confirmation. Only the current draft revision can be submitted. After a form changes, copy any useful answers, discard the old draft and review the new questions.
4. Filter **My tickets** by subject, topic, reference or status. **Needs my reply** shows open requests with a pending question. Check **My work** as the assigned provider. The submitted service answers appear once.

## Distribute team tasks

Under **People**, assign providers to the team and set concurrent task slots. In **Reports > Capacity**, expand **Distribute unclaimed tasks**. Select a team and preview assignments. The proposed provider and occupied slots after each assignment appear in order. Review and apply. Refresh the preview if a claim, allocation or other relevant change intervenes. The queue retains excess tasks. Providers continue to receive work through their existing task lists and notifications. No background assignment was enabled.

## Review deadlines and reply delays

In **Reports**, choose 7, 14, 30 or 90 days in **Performance period**. **Service targets** uses the request start date. Open a policy to see up to 25 waiting requests ordered by next deadline, including overdue work. The next deadline is first response until a response is recorded, then resolution. **View in queue** filters manager assignments, approvals and system waits by request reference. Use **Show all work** to clear the link.

**Requester replies** uses the question date. It counts prompts including resolution confirmations. A request can have several prompts. A reminder alone never counts as a closure. The after-reminder figure is a subset of answered. Expand a service to inspect up to 25 of its oldest outstanding questions in the selected period. **Review waiting task** opens the matching work. This report shows dates and IDs without question or reply text.

## Recover a blocked receipt

An administrator opens **History > Review failed work** on the affected step and sends it to a manager. In **Reports > Withdrawal reviews**, inspect the affected workflows and enter a decision safe to share with the requester. Choose **Retry blocked receipt** to requeue the original delivery and allow the parent to continue once the receipt is confirmed. Completed siblings remain complete. Refresh a stale review before deciding. This action is unavailable during an in-flight delivery. To close the work instead, assign verification for every completed or uncertain effect. **Keep request open** leaves delivery state unchanged.

## Remaining work

- Draft expiry and governed disposal, sensitive free-text handling, exports and broader request field controls.
- Multiple shifts, exceptional opening days, service-wide pauses and targets spanning more than one calendar. Reply measures do not classify customer intent.
- A separate terminal failure state, recovery for other step types and provider-specific compensation. Scheduling by shifts or skill remains separate from team capacity.
- Identity remapping across organizations, migration reconciliation, sustained load, manual assistive technology checks and physical devices. Live service integrations are deferred.

## Verification entry points

[Portal](../../scripts/browser-portal.mjs) and [team walkthrough](../../scripts/browser-fallback.mjs) run as part of [acceptance](../../scripts/acceptance.mjs). See the [service](../../test/service-routing.test.ts), [reply](../../test/clarifications.test.ts), [draft](../../test/support.test.ts), [archive](../../test/workspace-archive.test.ts) and [SilicaUI](../../test/silica-ui.test.ts) checks. All write scenarios use isolated test workspaces.
