# Workflow voting and coverage through migration 076

[Earlier guide](OPERATIONS-072.md) / [Decision proposal](../00-governance/ADR-020-SERVICE-COVERAGE-AND-VOTING.md) / [Test record](KERNEL-MILESTONE.md)

## Require independent decisions

1. In **People**, make sure there are enough active managers who can review the request independently of its requester.
2. Open an approval in **Workflows**. Select a named first manager under **Assigned to**. Choose **Decision rule**. Reporting-line approvals retain their single-manager rule.
3. Choose **Test run**. For a two-of-three decision, approve once, decline once and cast a third vote. Check the resulting path and restart to try two matching votes.
4. Publish and submit as a different user. In **Reports > Decisions to make**, the first manager sees the threshold and running tally. Vote to approve or decline. The next eligible manager receives the work if a decision is still needed.
5. Check the final result under **My requests**. Internal votes stay in the audit history. Group voting has no individual explanation field.

| Rule | Continue workflow | Decline request |
|---|---|---|
| Both of two | Two approvals | First decline |
| Two of three | Second approval | Second decline |
| All three | Third approval | First decline |

All workspace managers are potential reviewers after the first assignment. The manager with the fewest open approvals goes first. The requester and previous voters are excluded. A manager can delegate before voting. The original deadline remains in force across the handoffs. Existing conditional skips and timeout behavior continue to apply.

If no eligible manager remains, an administrator can add another manager in **People** and route the pending decision under **Unassigned approvals**. Votes already recorded stay in place. A retry cannot count a vote twice.

## Combine regional support hours

In **Services**, edit a service and choose **Weekdays, custom hours** for the resolution target. Under **Resolution coverage**, select **Add resolution region** and configure the time zone and hours. Add shifts, recurring exceptions, specific dates and holidays separately on each desk. Select a separate first response calendar for independent coverage or let it inherit resolution coverage.

The primary desk and up to three additional desks must use distinct zones per target. Any open desk advances the clock. For example, 09:00 to 17:00 UTC plus the same hours in New York covers 13 unique hours on an ordinary January weekday. A New York holiday closes only that desk. A priority configured for continuous coverage still counts every minute. A configured pause on a requester question suspends resolution across all desks.

Start a new request and open **Reports > Service targets**. Expand its policy to see the desks saved on submission. Changing the service later preserves the earlier request's policy.

## Schedule rotating crews

In **People > Organization**, select a team and open a provider's **Shifts and credentials**. Add a weekly shift. Set **Repeat shift** to every two, three or four weeks and choose the **First Monday** of the first active week. Save capacity. Add another shift with a different anchor for alternating hours. A Sunday overnight shift belongs to its starting week. A day off suppresses work on the selected day and shifts originating that day.

In **Reports > Team capacity > Shift coverage and credentials**, select the team and open **Plan shift coverage**. Choose the start date, check time, time zone, period and required skills. Choose a minimum number of slots. Select **Check coverage**, then **Only show gaps**. The planner checks 7, 14, 28 or 90 dates. A spring-forward time that does not occur is skipped. An ambiguous fall-back check follows PostgreSQL's standard-time interpretation.

Slots represent configured capacity before work is assigned. Only on-shift providers with all selected credentials current at the selected instant count. An unset slot limit contributes zero. Live dispatch still checks actual workload and current qualifications.

## Schedule managed backup capture

Under **Administration > Retention controls**, choose **Backup frequency** and save. Use **Review backups** to find the workspace ID, due time and last operator check. Refresh after running the [operator procedure](INTEGRATIONS-AND-RECOVERY.md#scheduled-capture). The default is manual only. Scheduling cannot remove a backup. Saving policy changes clears earlier removal approvals.
