# ADR-020 - Service coverage, scheduled capture and group decisions

**Status** Proposed  
**Date** 2026-12-18  
**Owner** NounIQ platform team

## Context

An agreement may span desks with independent working dates. A weekly roster cannot express alternating crews. Backup ages alone cannot establish whether a recent copy exists. A single manager decision cannot demonstrate dual control.

## Considered options

- Adding regional working durations double-counts overlap. A union of actual intervals counts only minutes with coverage.
- Copying future shifts into daily records complicates renewal and daylight saving changes. An anchored weekly recurrence remains editable as one rule.
- Running backups inside the API would require access to private archive bytes and the operator connection. Existing operator tooling already owns this boundary.
- Separate ordinary approval steps can route back to the same manager. Concurrent voting opens several active inbox items and requires a policy on unused votes. Sequential votes can retain one owner and a single deadline.

## Decision

Pin up to four named-zone desks to each service target. Combine their windows in absolute time, preserving exceptions in each local zone. Use the same calculation for deadlines and pause deductions. Keep the elapsed-time priority override.

Use Monday-based rotation weeks in the team member's time zone. A manager may check staffing for a particular time, skills and minimum number of concurrent slots. Keep actual scheduling and claims subject to the live eligibility check.

Store the optional capture interval with workspace retention. Require a separately started operator for each workspace. Serialize capture under the tenant lock and count a successful manual capture toward the next due time. Keep operator health outside exported workspaces. Continue to require separate approval and execution for disposal.

Offer two unanimous votes, a two-of-three majority or three unanimous votes on a named-manager step. Only one manager holds the decision at a time. Route subsequent votes to eligible workspace managers with the fewest open approvals, then by actor ID. Exclude the requester and prior voters. Managers can delegate to another eligible manager. A coverage rule cannot send the task to a prior voter. Every recorded vote stays associated with its actor and is audited. Finish when the threshold is reached or cannot be reached. An unavailable next manager leaves work for administrative routing. The original deadline continues.

## Consequences

The voting pool is the workspace manager role. Use this mode only for requests appropriate for that audience. Existing steps keep single-manager behavior. Publication checks the manager count. A later suspension, a requester who is also a manager or a shortage of independent voters can require an additional manager before work resumes. Delegation does not count as a vote.

The planner gives point-in-time capacity. It cannot predict future demand, unplanned absence or actual queue depth. An operator must monitor backup checks, storage and recovery. This does not establish a service guarantee.

## Verification

Use the [operating guide](../07-delivery/OPERATIONS-076.md), [service tests](../../test/service-operations.test.ts), [backup tests](../../test/managed-backups.test.ts) and [browser acceptance](../../scripts/acceptance.mjs). Revisit on changes to role authority, assignment rules, timing, storage or recovery.
