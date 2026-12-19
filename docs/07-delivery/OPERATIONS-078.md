# Approval groups and workforce demand

[Migration 079](OPERATIONS-080.md) replaces half-hour samples with shift boundaries and shares one daily budget across teams. The settings below describe the earlier release.

Migrations 077 and 078 add designated reviewers and private scenarios. Existing approvals retain their assignment rules. The migrations create no groups and make no staffing changes. See [ADR-021](../00-governance/ADR-021-APPROVAL-GROUPS-AND-FORECASTS.md) for design decisions and [Operations through 076](OPERATIONS-076.md) for shifts and calendars.

## Route a purchase to a committee

1. As a designer, open **People > Organization > Approval groups**. Give the group a distinct name, select active managers and choose **Save approval group**. Membership is limited to 100. A provider team and an approval group have separate permissions.
2. In **Workflows**, select an approval step. Under **Assigned to**, choose the group. Set **Decision rule**. You can use a single approval, both of two, two of three, or all three. Save the draft, test and publish. Publication checks the minimum pool size.
3. Submit as a separate requester. The next eligible manager with the fewest pending approvals receives the decision. A requester and anyone who has voted are excluded. Temporary coverage and manual reassignment obey the same group boundary.
4. Open the decision in the manager workspace. Vote, then continue with another eligible manager. Check the outcome in **My requests** as the requester. A majority can finish as soon as the outcome is decided.
5. Reopen the group. Inspect pending work and the manager count required by each latest publication that references it directly. Try deselecting a manager to see shortages before saving. The list does not enumerate old versions, indirect dependencies or specific requester exclusions.

If every eligible manager is unavailable, the decision remains open. Add a qualified manager to the group. Saving repairs unassigned work and replaces ineligible reviewers, retaining recorded votes. Removing manager access or suspending a member removes them from the group. Reinstating access does not add them back automatically. Reload before retrying a conflicting edit.

**Retire from new publications** prevents new use and leaves existing releases operational, including new requests on those releases. To stop new requests, change the service's availability separately. Clear retirement to publish against this group again. When transferring workflows, map every approval group to a non-retired group in the destination workspace.

## Compare demand with staffing

1. As a manager, open **Reports > Team capacity > Workforce demand forecast**. Choose a team, time zone and 4, 8 or 12 weeks of history. Select 7, 14, 28 or 90 future dates starting tomorrow. Select skills to narrow the forecast, or leave them clear for the whole team.
2. Choose **Generate forecast**. Review historical arrivals, open work, the demand and capacity chart and the baseline ending backlog. **Refresh forecast** takes a new snapshot of current work and staffing.
3. Change effort, productive time, arrival growth or extra arrivals per day. The default is 60 minutes per task, 80% productive time, no added demand and the current backlog included. The baseline stays fixed for comparison. A day with 12 arrivals, 2 open tasks and 8 staffed hours has capacity for 6.4 tasks at those settings. That leaves 7.6 tasks, or 9.5 extra staffed hours to clear them.
4. In **Saved scenarios**, name and save the assumptions. Apply them to any current forecast, replace them or remove them. Only that manager in this workspace can see them. They store assumptions including the backlog choice. Team, dates, skills and calculated results come from the open forecast.
5. Select **Only days with backlog** to locate shortfalls. **Download forecast CSV** includes the entire period regardless of filter or pagination. Use **Reset assumptions** to return to the baseline.

### Interpreting the numbers

- History includes the initial queue and each transfer into the team. Claiming, releasing and reassigning within the team do not add demand. Counts include zero-arrival dates since the first recorded arrival or first complete day after team creation. Today is excluded.
- Each day uses the mean of matching weekdays, falling back to the available daily mean. No history gives a zero baseline. Use extra arrivals to model new demand. With at least 21 complete dates, **How the forecast works** shows mean absolute error for the last seven days using only preceding data.
- Capacity requires positive work slots. Rotations, overnight work, absences and credential validity are sampled at real half-hour midpoints. Each provider contributes up to eight hours per date. Concurrent slots do not multiply hours. A provider without restricted shifts may contribute on weekends. Check the roster before making decisions.
- Skills must all match. Work can appear even when nobody currently holds the required skill. A skill forecast assumes matching hours can be dedicated to that work. Avoid summing overlapping forecasts, especially for people on multiple teams.
- Open tasks count as whole tasks. The estimate carries remaining work forward and discards unused capacity each day. Extra hours indicate what it would take to clear the backlog on that date. Summing this column would repeatedly count carried work.
- These are planning estimates. The planner never updates the roster, claims work or promises service completion times.

## Recovery

Workspace archive review checks approval assignments against group membership. A change to a group since capture flags changed work. A change to private saved views flags changed drafts. Review the differences and capture a fresh archive before activation. See [recovery procedures](INTEGRATIONS-AND-RECOVERY.md).
