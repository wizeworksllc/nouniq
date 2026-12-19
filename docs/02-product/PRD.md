# Product requirements document

**Status:** Proposed implementation specification based on Decided product direction. **Audience:** Product, engineering, design and pilot customers.

## Core objective

Enable organizations to describe, design, run and understand people-and-system workflows while minimizing effort for all participants. Full enterprise controls must be possible without making basic use complicated.

## Functional requirements

| ID | Requirement | Priority | Acceptance evidence |
|---|---|---|---|
| FR-001 | Requester can describe need from a single entry point | P0 | Successful entry without choosing technical ticket taxonomy |
| FR-002 | Service catalog can route to a published workflow | P0 | Eligible user starts correct version of a service |
| FR-003 | Workflow definitions are versioned and publishable | P0 | Draft does not mutate existing executions |
| FR-004 | Engine supports trigger, condition, action, wait, task, approval, completion | P0 | End-to-end test with all node types |
| FR-005 | Human tasks can be assigned, reassigned, completed and escalated | P0 | Roles and audit verified |
| FR-006 | Requester receives understandable status and next step | P0 | No internal-only workflow jargon surfaced |
| FR-007 | Agents have a unified, prioritized work queue | P0 | Filter, claim, handoff, respond and resolve |
| FR-008 | Managers can approve and identify blockers | P0 | Current ownership and cause of delay visible |
| FR-009 | Administrators can configure simple workflows visually | P0 | Drag, connect, configure, validate, publish |
| FR-010 | Tenant-aware roles and access policies | P0 | Unauthorized cross-tenant and cross-team access blocked |
| FR-011 | Audit records cover workflow changes and decisions | P0 | Reconstruct decision, actor, old/new versions |
| FR-012 | Email request creation and threaded responses | P0 | Reply maps to correct conversation without duplication |
| FR-013 | APIs and signed outbound webhooks | P1 | Integration scenario with replay protection |
| FR-014 | SLA policies, timers and escalation rules | P1 | Timezone/calendar tests and breach events |
| FR-015 | Search, reports, trend and bottleneck analysis | P1 | Manager answers core questions without SQL |
| FR-016 | Reusable workflow templates/subworkflows | P1 | Template change/version policy explicit |
| FR-017 | External monitoring can create/correlate incidents | P1 | WizeLens-like sample integration works independently |
| FR-018 | Optional intent extraction/AI assistance | P2 | Disabled mode remains fully functional |
| FR-019 | Tenant-specific custom noun types and relations | P2 | Governed schema changes and search work |
| FR-020 | Advanced change management / CMDB | Later | Separate scope and acceptance criteria |

## Nonfunctional requirements

- **Security:** least privilege, tenant separation, secret isolation, signed webhooks, traceable privileged actions.
- **Reliability:** durable runs, idempotent side effects, exponential retry, DLQ/manual recovery, no silent lost work.
- **Accessibility:** WCAG 2.2 AA target, keyboard-accessible builder alternatives and readable state.
- **Performance:** observable response-time budgets and scale tests to be established; never promise unmeasured guarantees.
- **Observability:** traces, run diagnostics, structured logs, workflow/event correlation, per-tenant error visibility.
- **Portability:** exportable workflow definitions, data export plan and vendor-neutral contracts.
- **Privacy:** data minimization, configurable retention, request deletion/archive policies, logged administrative access.

## Initial end-to-end journeys

The [six acceptance scenarios](USE-CASES.md) cover the requester, provider, manager and administrator roles that participate in each journey.

## Explicit exclusions from initial release

No complete CMDB, advanced financial purchasing, full HRIS replacement, universal no-code programming language, built-in AI dependency, or mandatory WizeLens connection. Exceptions require scope approval.
