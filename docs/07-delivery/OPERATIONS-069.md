# Service operations through migration 069

[Earlier walkthrough](OPERATIONS-067.md) / [Proposed decisions](../00-governance/ADR-018-SERVICE-CONTROLS.md) / [Verification record](KERNEL-MILESTONE.md)

## Recover a failed workflow

1. As an administrator, open **History**, find a blocked step and select **Review failed work**. Send the reason to the manager. For a blocked launch, restore service availability or requester eligibility first.
2. As a manager, open **Reports > Withdrawal reviews** and choose **Review withdrawal**. Check the failed step, other branches and recorded effects. Enter a decision that is safe to share with the requester.
3. Choose **Retry blocked receipt** for a delivery or **Retry blocked launch** to start a group of child workflows that failed before creating any children. If multiple steps are blocked, review the list and choose **Retry all blocked branches** to queue the listed retries together.
4. Check **History** for each outcome. A retry reuses the original receipt identity or pinned child versions and submitted answers. The worker continues the parent after the dependencies succeed. Completed siblings stay complete.
5. If any action is in flight, wait for it to settle. A stale review requires a refresh. A change to the request data or workflow version needs a separate request. To close failed work, assign verification for completed and uncertain effects. Clear follow-up selections before a retry.

Retrying a group makes the queue changes together. Downstream actions complete independently and can fail again. External actions outside these two supported retry types still use their own reconciliation procedures.

## Route by skills

1. In **People > Organization**, select a team. Enter a provider's **Team skills** and available concurrent tasks. Select **Save capacity**. Skill matching ignores case and repeated whitespace. Each member can have up to 16 comma-separated skills per team. Use the same names in the builder.
2. In **Workflows**, assign a provider task to a team queue. Enter **Required team skills** and simulate it. Publishing requires an active team member with every listed skill. This check also applies to pinned child workflows.
3. Submit a request for the published version. Only qualified team members can see or claim its queued task. A manager can reassign the task to another qualified provider. The queue keeps its skill requirements if the last qualified member leaves.
4. In **Reports > Team capacity**, select **Distribute unclaimed tasks**. Preview and apply. The preview considers the first 500 waiting tasks in priority, due date and queue order. It proposes up to 50 assignments to matching providers with the lowest share of slots in use. Unmatched requirements appear in the preview. Full, zero and unset allocations are excluded from dispatch. Manual assignment and self-claim still use skills independently of capacity.
5. Inspect **Capacity allocation history** for the skills recorded with a staffing change. A skill edit affects new claims and assignments. Review existing assignments separately when a qualification changes.

Skills are administrator-maintained labels. The application does not certify credentials, infer equivalence between terms or maintain a shift roster. Dispatch is manager-initiated.

## Review retention before removing anything

Under **Administration > Retention controls**, choose separate ages for internal drafts and closed-request files. Each can be kept indefinitely or reviewed after 30, 90, 180, 365 or 730 days. Existing records can become eligible immediately after saving. Saving alone never removes anything.

- Draft age starts at the last save. The preview shows an aggregate count. Removing a draft also removes its draft uploads. Customer portal drafts have a separate setting under **Public support portal**.
- File age starts at closure or a later upload, whichever is later. The preview shows request and file identifiers and ages. Held and quarantined files are excluded. Use **Attachment controls** to investigate individual files or place a hold before cleanup.
- Select **Preview cleanup**. Each batch covers up to 100 private drafts and 50 files, oldest first. On disposable test data, verify the selection, tick the confirmation and choose **Remove reviewed records**. A changed selection or policy invalidates the preview. A duplicate submission cannot apply to a different batch. Preview again for remaining records.

The audit keeps policy and batch counts and records individual attachment removals. Cleanup does not erase the request, messages, audit, prior downloads or backups. Use the [isolated recovery procedure](INTEGRATIONS-AND-RECOVERY.md#review-and-activate-an-isolated-workspace) after policy changes. A stale copy can fail the visibility, file or draft checks.

## Use different calendars for response and resolution

In a service's settings, configure the resolution target and first response allowance. Under **First response calendar**, use the resolution calendar, count around the clock or set independent business hours. Each business calendar has its own time zone, split shifts, days, holidays and exceptions.

For example, use a 15-minute around-the-clock response with an eight-working-hour resolution. Customize urgent priority and select **Use 24-hour coverage for urgent priority** to count nights, weekends and holidays for both urgent targets. A configured pause for a requester reply still applies only to resolution.

Save and submit a new request. In **Reports > Service targets**, expand its policy to compare calendars. The next target is the earliest outstanding deadline, including when resolution comes first. Changing priority recalculates from the original start. A completed response keeps its original priority. Existing requests keep their policy snapshots.

## Evidence and remaining boundaries

The [automated scenarios](../../test/service-operations.test.ts) use separate test tenants. The [browser suite](../../scripts/acceptance.mjs) covers the builder, capacity history, claims, calendar editing, policy previews, launch repair and parallel retries. Automated deletion tests use aged synthetic data. The [retention walkthrough](../../scripts/browser-retention.mjs) verifies that consent is required, deletes a newly created and artificially aged draft in a disposable acceptance workspace and confirms the newer draft survives. It is isolated from Delivery lab.

If a burst of page loads hits a session rate limit, a workspace lookup retries once for waits up to 30 seconds. For a longer wait or repeated failure, use **Retry opening workspace** after the indicated delay. The route stays intact and this logic never replays a form submission.

Further work includes verified credential lifetimes, scheduling by availability, cross-calendar handoffs inside a single target, retention across messages and backups, and provider-specific reversals. Physical-device and manual assistive technology checks are separate from browser emulation.
