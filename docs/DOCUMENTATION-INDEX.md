# Documentation index

[The new screens](07-delivery/OPERATIONS-086.md) tells where each thing is after the redesign, with migrations 085 and 086. See [ADR-026](00-governance/ADR-026-REDESIGN.md). [ADR-027](00-governance/ADR-027-LEGAL-PAGES.md) explains the legal pages and the checkbox at signup.

[Page standards](03-experience/PAGE-STANDARDS.md) are the rule for every workspace page, with the version 2 boards. See [ADR-040](00-governance/ADR-040-PAGE-STANDARDS.md) and [ADR-039](00-governance/ADR-039-PEOPLE-AND-INVITES.md) for people and invites.

[Operations through migration 084](07-delivery/OPERATIONS-084.md) covers requester and customer ratings, draft activity, first responses and follow-ups. See [ADR-024](00-governance/ADR-024-REQUEST-EXPERIENCE.md).

[Operations through migration 081](07-delivery/OPERATIONS-081.md) covers service incidents, maintenance, guides and suggested intake. See [ADR-023](00-governance/ADR-023-SERVICE-UPDATES.md).

[Operations through migration 080](07-delivery/OPERATIONS-080.md) covers cross-team limits, selective dispatch, recorded handling time, shift calculations and equipment due dates and renewals. See [ADR-022](00-governance/ADR-022-SHARED-WORK-AND-CUSTODY.md).

[Operations through migration 078](07-delivery/OPERATIONS-078.md) covers designated approval groups, staffing impact, demand forecasts, private planning scenarios and CSV export. See [ADR-021](00-governance/ADR-021-APPROVAL-GROUPS-AND-FORECASTS.md).

[Operations through migration 076](07-delivery/OPERATIONS-076.md) covers independent manager votes, regional calendars, rotating teams, capacity planning and scheduled backup capture. See [ADR-020](00-governance/ADR-020-SERVICE-COVERAGE-AND-VOTING.md).

[Operations through migration 072](07-delivery/OPERATIONS-072.md) covers credential expiration, shift coverage, conversation holds and managed workspace backups. See [ADR-019](00-governance/ADR-019-STAFFING-AND-RETENTION.md).

[Operations through migration 069](07-delivery/OPERATIONS-069.md) covers manager recovery, skills-based assignment, retention and separate service calendars. See [ADR-018](00-governance/ADR-018-SERVICE-CONTROLS.md).

[Operations through migration 067](07-delivery/OPERATIONS-067.md) covers calendars, service pauses, privacy, file disposal, closure reasons and recovery. See [ADR-017](00-governance/ADR-017-SERVICE-OPERATIONS.md).

[Operations through migration 062](07-delivery/OPERATIONS-062.md) covers customer drafts, reviewed service fields, team dispatch, reply reporting and receipt retries. See [ADR-016](00-governance/ADR-016-INTAKE-AND-RECOVERY.md).

[Operations through migration 061](07-delivery/OPERATIONS-061.md) covers the December 18 changes and links to setup and test evidence.

[Service operations through migration 060](07-delivery/SERVICE-OPERATIONS-060.md) covers catalog, portal, recovery, targets, file controls and operational checks.

Start with the [December 17 platform review](07-delivery/PLATFORM-REVIEW-2026-12-17.md) for implemented behavior, evidence gaps and recommended next steps across the product.

| Area | Files | Why they exist |
|---|---|---|
| Governance | `00-governance/*` | Decisions, unresolved questions, vocabulary, traceability |
| Strategy | `01-strategy/*` | Vision, differentiation, user needs, validation |
| Product | `02-product/*` | Requirements, capabilities, service patterns, initial workflows |
| Experience | `03-experience/*` | Role-specific UX, entry experience, builder, design system |
| Platform | `04-platform/*` | Architecture, execution engine, models, security, APIs, operations |
| Integrations | `05-integrations/*` | External integration rules and WizeLens boundary |
| Brand | `06-brand/*` | Identity, colors, writing, asset handling |
| Delivery | `07-delivery/*` | Release gates, quality, migration, decisions |
| Examples | `08-examples/*` | End-to-end scenarios and Mermaid diagrams |
| Templates | `templates/*` | Repeatable specs and review checklists |

## Suggested reading order by role

**Founder/product:** vision → principles → PRD → market validation → roadmap → open questions.

**UX/design:** brand standards → experience architecture → request intake → workflow builder → design system → accessibility.

**Engineering:** ADRs → architecture → domain model → workflow engine → security → API/event contracts → integration rules → operations.

**Sales/implementation:** value proposition → personas → service templates → migration → commercial hypotheses.

## Source hierarchy

1. The owner-approved original Nouns in Action mark and chosen board (`assets/official-brand-board-reference.webp`).
2. Explicit product decisions captured in `00-governance/DECISIONS.md`.
3. Proposed specifications in this package, pending approval.

If documents disagree, log the conflict as a decision instead of silently overwriting the brand or product baseline.
