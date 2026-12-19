# Canonical workflows and acceptance scenarios

## UC-01: Report a workplace or technical problem
**Trigger:** requester describes problem. **Normal path:** service match → context questions → create request → route to work queue → provider investigates → requester updates → confirm outcome → close. **Exceptions:** duplicate, wrong team, user unresponsive, priority escalation. **Accept:** no classification jargon required; complete history linked.

## UC-02: Request paid software
**Trigger:** employee requests licensed tool. **Normal path:** establish identity and license type → check eligibility → manager approval only if necessary → provision via connector or manual task → verify access → communicate completion. **Exceptions:** denial, no budget/license, approval delegation, provisioning failure, requester cancellation. **Accept:** approvals traceable; requester sees human explanation.

## UC-03: Onboard an employee
**Trigger:** approved new-hire record/request. **Normal path:** verify required details → start parallel HR/IT/facilities tasks → honor dependencies and deadlines → manager validates readiness → outcome. **Exceptions:** delayed start, missing equipment, cancellation, duplicate hire. **Accept:** one employee-facing status over many child work items.

## UC-04: Resolve delayed request
**Trigger:** policy timer reached or manager opens blockers view. **Normal path:** identify blocker → explain policy and responsible actor → notify/escalate → update SLA treatment → record action. **Exceptions:** business-hours calendars, leave/delegation, paused timers. **Accept:** evidence explains why a workflow has not progressed.

## UC-05: Create and publish a new service
**Trigger:** authorized process owner starts from template. **Normal path:** choose service → edit form → drag/configure workflow → validate simulated outcomes and permissions → publish version → make service visible to eligible users. **Exceptions:** graph invalid, missing credentials, permission conflicts, process owner rollback. **Accept:** existing executions stay on original version unless explicitly migrated.

## UC-06: WizeLens-detected incident (integration)
**Trigger:** signed external event from WizeLens connector. **Normal path:** deduplicate/correlate event → incident workflow → notify responders → show diagnostic link → coordinate human resolution → communicate status back if configured. **Exceptions:** duplicate retries, alert storm, monitoring false positive, out-of-order resolved event. **Accept:** NounIQ remains fully operable without WizeLens; WizeLens can target other ITSM tools.

## Cross-cutting required checks

For each scenario test unauthorized users, browser refresh, concurrency, email replays, mobile and keyboard, redaction of sensitive data, notification failures, audit completeness, and recovery from a temporarily unavailable integration.
