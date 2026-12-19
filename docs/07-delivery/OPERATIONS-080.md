# Shared workloads, planning and equipment returns

[Open the workspace](http://localhost:4310/workspace) · [Approval groups and scenario basics](OPERATIONS-078.md) · [Design decisions](../00-governance/ADR-022-SHARED-WORK-AND-CUSTODY.md)

Migrations 079 and 080 preserve existing loans, requests and assignments. They add no automatic due dates or mandatory time entry. All new controls use SilicaUI and the existing workspace layouts.

## Set a limit across teams

1. As a designer, open **People > Organization**. Add a provider to a team and configure team slots, relevant skills and shifts. Positive slots make that team eligible for forecasting and automatic distribution.
2. Open **Shared provider limits** and select the provider. Check the teams and current task count. Set **Concurrent team tasks** to the total concurrent team work the provider can own across the workspace. Blank removes the shared cap. Zero pauses new team assignments. Existing tasks stay with their owners. Individually assigned work outside queues and manager approvals are separate.
3. Set **Daily forecast minutes** to the maximum budget per report date, from 1 to 1,440. The default is 480. Choose **Save shared limits**. The settings follow the same provider across their teams. Review them again if that provider leaves and later returns.
4. Under **Reports > Team capacity > Shift coverage and credentials**, compare current team slots with occupancy across teams. The capacity table shows configured team allocations. The coverage view accounts for the shared limit when showing slots currently available.

## Review a dispatch

Under **Reports > Team capacity > Distribute unclaimed tasks**, choose a team and select **Preview assignments**. The planner considers up to 500 tasks in priority, due-date and queue order. It proposes at most 50 assignments. It can shift an earlier proposal to another qualified provider to keep a specialist available without displacing current work.

Check skipped counts for missing qualifications, full team slots or shared limits. Clear checkboxes to keep particular tasks queued. **Apply assignments** commits only selected proposals. Changes to staffing or the queue can invalidate a preview. Preview again if that happens.

Under **My work**, a provider can see unclaimed tasks when their shared limit is full. Claiming is unavailable until they finish or release work. The limit also applies to manual reassignment into team work.

## Use observed effort in a forecast

1. On an assigned team task, expand **Handling time**. Enter the cumulative active minutes you spent on this assignment. Save before completing or releasing the task. A correction replaces the previous total. Zero clears it from aggregate calculations. Each new assignment has a separate total.
2. Open **Reports > Team capacity > Workforce demand forecast** as a manager. Choose the team, skills, time zone and period, then **Generate forecast**. Today is excluded from both arrival history and completion samples.
3. Expand **Recorded handling time**. Check how many completed tasks had positive entries. Each task contributes one sample comprising time recorded by its completing team. Work performed by a previous team is excluded. Fewer than ten measured tasks triggers a warning. Use mean, median or 90th percentile to change the effort assumption. The baseline stays fixed.
4. Review the daily table, then **Download forecast CSV**. The export includes days outside the current page and includes shared provider counts and hours reserved for other desks.

A shift contributes time from its opening minute until its closing minute. Rotation, overnight shifts, days off, daylight saving changes and credential dates affect eligibility. Each moment of simultaneous coverage is split equally across the provider's teams with positive allocations. The daily budget caps the union of those shifts proportionally. A zero shared limit removes the provider from capacity calculations. If no shifts are specified, the provider is available every day subject to days off and the budget.

For example, a provider with a six-hour daily budget shared by two fully overlapping desks contributes three hours to each desk. At 80% productive time and 45 minutes per task, each desk has capacity for 3.2 tasks a day, or 44.8 over 14 days. Compare team projections with the same reporting time zone. Skill projections within a team may still overlap. Estimates do not dynamically redistribute unused capacity from a quiet team.

## Issue, extend and return equipment

1. A requester opens **Assets** and submits an equipment request. A manager assigns the request to a provider.
2. The assigned provider opens **Equipment handoff**, selects the item and optionally sets **Return by (optional, UTC)**. **Issue equipment** records custody. Empty dates remain open-ended. A manager can add an initial date to an undated loan.
3. On **Home**, the borrower sees reminders for overdue equipment and returns due today or within the following six UTC dates. **Review my equipment** opens **Assets**. Under **Equipment issued to me**, expand **Request extension** and choose a later date. The borrower can withdraw a pending request.
4. A manager opens **Reports > Equipment > Equipment loans and extensions**. Filter by status or search by borrower, inventory reference or title. The shared table and card switch changes the list layout. Another manager is required for a manager's own loan. Only approval moves the date. A declined request retains the original date. An expired proposed date cannot be approved.
5. The borrower chooses **Submit return request**. This withdraws a pending extension and removes the loan from return reminders. It does not record receipt. Assign the return task to a provider who can verify the item, record its return and complete the task. The asset's custody history remains available under **Assets** for designers.

Reminders appear inside the application. No external mail, identity provider or automated inventory adjustment is needed. Managers see current loans for their workspace. Review access is audited. The archive review detects changed loans, terms, return links, provider limits and effort entries before activation.

## Verify a past return

As the original borrower, choose **Assets > Equipment issued to me > My equipment > Past returns**. If a loan's return date changed, expand **Return date history** to see the original date, each extension request and the outcome. Choose **Download return receipt** to save a text record with the inventory reference, loan and request IDs, issue time, final due date and recorded return time. **View original request** reopens the issue request. Return receipts and date history are restricted to the borrower in the active workspace. A designer's separate custody view remains available for an individual asset.
