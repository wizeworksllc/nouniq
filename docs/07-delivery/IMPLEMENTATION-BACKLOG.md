# Initial engineering backlog (dependency-oriented)

These epics describe the original build order. Current delivery status, verified user journeys and remaining decisions are recorded in the [requirements matrix](PLATFORM-INTEGRATION-PLAN.md) and [verification log](KERNEL-MILESTONE.md).

| Epic | Initial deliverables | Dependency | Exit evidence |
|---|---|---|---|
| E01 Tenancy/identity | tenant, memberships, roles, auth, service identities | stack decision | negative tenant access tests |
| E02 Audit/events | event envelope, outbox/inbox, audit trail | E01 | dedupe/recovery tests |
| E03 Definitions | graph schema, parser, validator, versions | E01 | graph conformance tests |
| E04 Execution | durable runs, waits, task creation, retries | E02/E03 | crash/replay tests |
| E05 Services | catalog, rules, form schema, eligibility | E01/E03 | eligible service tests |
| E06 Human work | tasks, approvals, queues, history | E04 | approval escalation tests |
| E07 Requester UX | intent entry, forms, timeline | E05/E06 | common request usability |
| E08 Builder UX | drag-and-drop + accessible alternative, simulation | E03/E04 | publish and test flow |
| E09 Admin/manager | owner views, approvals, blockers, audit | E06/E02 | manager/admin journeys |
| E10 Email/notifications | identity, threading, templates, delivery | E05/E06 | reply and replay tests |
| E11 Integrations | signed webhooks, credentials, adapter SDK | E02/E04 | independent adapter tests |
| E12 Pilot hardening | telemetry, restore, testing, docs, migration | all | supervised customer pilot |

## Definition of ready

User job, acceptance conditions, error paths, permission matrix, data classification, analytics hooks, UX prototype, test plan and dependencies are explicit.

## Definition of done

Code/review, migrations, observability, security and accessibility tests, docs/runbooks, backward compatibility and owner signoff when design or product behavior changes.
