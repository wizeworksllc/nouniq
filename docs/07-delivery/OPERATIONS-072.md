# Staffing and retention through migration 072

[Earlier operations](OPERATIONS-069.md) / [Proposed decision](../00-governance/ADR-019-STAFFING-AND-RETENTION.md) / [Verification](KERNEL-MILESTONE.md)

## Set provider availability

1. As an administrator, open **People > Organization**. Select a team and a provider. Set concurrent capacity and comma-separated team skills.
2. Open **Shifts and credentials** for the provider. Choose the staffing time zone. Set the last valid day for any skill that requires renewal. Blank dates stay valid indefinitely. Renew by saving a later date.
3. Add a weekly shift, select weekdays and choose hours. For an overnight shift, set the end earlier than the start. Use a second window for a split shift. Save a day off to exclude that date, including overnight spill. Save capacity.
4. As a manager, open **Reports > Team capacity > Shift coverage and credentials**. Choose a team to see active staffing, free slots before matching, current assignments, schedules and skill warnings. The report refreshes every 30 seconds. A dated skill enters its warning window 30 days before expiration.
5. Preview assignments. New team assignments and claims require an active shift and all current skills. A stale selection requires a new preview. Unmatched work stays queued. Confirm assignments, then check My work as the provider.

Each team membership supports up to 14 weekly windows and 100 days off. Shift start is inclusive and end exclusive. Local time follows the configured zone across daylight saving changes. No windows means all hours except days off. Existing members start in UTC. An unset capacity contributes no automatic slots.

A shift ending leaves existing tasks assigned. A required skill expiring at local midnight, or being removed, blocks completion immediately. The worker returns unfinished affected tasks to the team and records the release. Renewing the qualification lets that provider compete for work again. Named individual steps, approval delegations and service calendars are independent. An administrator supplies skill dates. No external certifying authority is contacted.

## Review closed conversations

Open **Administration > Retention controls**. Set **Conversations since request closure** and save. The choices are indefinite or 30, 90, 180, 365 or 730 days. Open **Conversation holds**, enter the full request UUID and check the current hold. Set or release it before previewing. A held attachment also protects the conversation. File retention has its own controls.

**Preview cleanup** includes up to 50 closed conversations alongside any eligible attachment and draft batches. Review the IDs and counts without reading message content. Check the authorization box and select **Remove reviewed records** only when every category is ready. Preview again to check for more.

Cleanup replaces shared updates, private handoff notes, questions and replies with a removal notice. It retains record IDs, timing, outcomes and audit history. It does not delete request answers, decision reasons, inbound mail, notification copies, exports or backup files. Older copies require their own review.

## Manage workspace backups

Set **Managed backups since capture** and the minimum recent copies to keep (1 to 50). The default keeps all backups. Use **Review backups** to see the workspace UUID and the inventory. The [operator procedure](INTEGRATIONS-AND-RECOVERY.md#managed-workspace-backups) covers capture and verification.

Hold any active copy to prevent removal. A hold cancels approval. Releasing a hold requires fresh review. The newest minimum set stays protected regardless of age. For each eligible copy, check the authorization box and select **Approve removal**. Cancel approval before the operator starts. Any saved policy change invalidates pending approvals. After the operator runs cleanup, refresh the list to see removal receipts.

The administrator never receives archive bytes through this screen. Each copy has its own hold. Set a backup hold separately when a conversation or file needs preservation in an archive. The policy covers managed tenant archives only. Other exports, database snapshots and remote storage require separate procedures.

## Verification and boundaries

Use disposable workspaces for removal tests. The browser scenarios [edit staffing and hold a conversation](../../scripts/browser-fallback.mjs) and [review synthetic archives](../../scripts/browser-retention.mjs). The [restore rehearsal](../../scripts/browser-restore.mjs) checks the managed file against the restored inventory.

Further work includes registry-based qualification verification, automated rotation planning, external storage lifecycle integration and provider-specific reversals. Physical-device and manual assistive technology review remain separate from automated browser checks.
