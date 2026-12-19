# Operational intelligence and reporting

## Guiding question

“What work has actually been accomplished, what is blocked, why, and what should happen next?” Avoid substituting closed-ticket totals for outcomes.

## Core measures

- Request-to-outcome cycle time; time spent waiting vs actively processing.
- Outcome rate and correctness; reopened / rejected / cancelled / partially completed.
- Workflow path frequency; bottleneck nodes; retry and failure rates.
- Time to first useful response; requester abandonment; extra questions asked.
- Work queue aging, ownership churn, task load and approval latency.
- SLA attainment with clearly specified business calendars, pauses and exclusions.
- Optional customer satisfaction and effort surveys with representative response context.

## Explanation-first analytics

A manager selects a service and can see which step causes delay, affected requests, accountable group and next actionable intervention. Filter and compare by service, team, location, time and outcome, subject to permission checks.

## Data architecture

Operational store is source of truth; event-derived read models support fast reporting with published lag indicators. Define metric formulas centrally and version them when definitions change. Do not include sensitive notes in broad analytics datasets.

## First release

Team work summary, aging and pending approvals; workflow runs by outcome, median and percentile durations; simple service trends. Advanced custom reporting is subsequent scope.
