# ADR-022 - Shared team workloads and equipment custody

**Status** Proposed  
**Date** 2026-12-18  
**Owner** NounIQ platform team

## Context

Counting one person's full shift for every desk overstates staffing. Sampling shifts every half hour loses short shifts and some daylight saving boundaries. A team needs a way to compare planning assumptions with observed work. Equipment loans also need due dates and an extension decision that cannot silently change physical custody.

## Considered options

- Treat team slots as hours, reserve fixed weekly percentages or divide a daily budget over actual shift overlap. Fixed percentages need independent maintenance for every staffing change.
- Infer effort from queue age or ask a provider for active time. Elapsed time includes handoffs, time off and waiting for information.
- Change the return date directly on the issue record or preserve the original date alongside successive requests and decisions.

## Decision

Use an optional per-provider concurrency limit for team assignments and a separate daily forecast budget. Serialize changes alongside team routing. Retain current work when a limit falls. Split overlapping time equally across desks with positive allocations. Cap the result proportionally for each person on each report date. Compute actual intervals from shift boundaries, local dates and clock changes for supported zones.

Let owners record a cumulative minute total for the current team assignment. Keep corrected totals separate across assignment revisions. Summarize positive effort for the completing team. Expose sample size and require a deliberate choice before applying an estimate. Limit dispatch to proposals reviewed against current state.

Record optional due dates as UTC calendar dates. Require an independent manager for initial scheduling of undated loans and renewal decisions. Append revisions against a locked tenant loan. A return request withdraws an outstanding extension. Only the equipment handoff records physical receipt. Surface reminders inside the app. No new outbound delivery is enabled.

## Consequences

Other teams may leave their allocated hours unused. The forecast is a planning assumption, independent of dispatch priority or real-time load. Skill forecasts can overlap. Handling time is voluntary and incomplete samples may be biased. These fields are retained with operational records. The new tables and custody state participate in workspace archive review.

The existing workspace manager privilege now covers the loan review list, with logged reads. A manager who borrows equipment cannot decide their own extension. An organization with one manager would need a second manager for those loans.

## Verification

[Operating guide](../07-delivery/OPERATIONS-080.md) and [milestone](../07-delivery/KERNEL-MILESTONE.md) cover concurrency, assignment changes, migration registration, recovery, daylight saving, custody and browser testing.
