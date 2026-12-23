# Engineering NounIQ

Start with the [documentation map](docs/DOCUMENTATION-INDEX.md), [decision register](docs/00-governance/DECISIONS.md) and [open questions](docs/00-governance/OPEN-QUESTIONS.md). Record material tradeoffs and owner decisions in dated ADRs using the [template](docs/templates/ADR-TEMPLATE.md). Keep proposals labeled until the owner accepts them. Track verified behavior and unfinished work in the [kernel milestone](docs/07-delivery/KERNEL-MILESTONE.md).

## Product and experience

Build the full NounIQ platform. Use milestones to sequence engineering and track every outstanding requirement through completion. Assess readiness against the product requirements and verified behavior. See the [scope decision](docs/00-governance/DECISIONS.md) and [platform scope](docs/02-product/PLATFORM-SCOPE.md).

- Center each change on a workflow, its human or automated action, and the business outcome. A workflow must be able to run independently of requests, tickets, AI and external monitoring.
- Preserve one governed history. Design distinct surfaces for requester intent/progress, provider tasks, manager decisions/blockers and administrator configuration. Follow the [experience architecture](docs/03-experience/EXPERIENCE-ARCHITECTURE.md).
- Implement every visual graph operation with a keyboard and structured-list path. Show the current responsibility and next action. Follow the [builder](docs/03-experience/WORKFLOW-BUILDER.md) and [brand standards](docs/06-brand/BRAND-STANDARDS.md), including light/dark readability, Inter and the approved four distinct silhouettes.

Every workspace page must follow the [page standards](docs/03-experience/PAGE-STANDARDS.md) and the version 2 boards. Read them before you add or change a page. Compare the page with its board before you call it done. If a page needs something that the standards do not allow, ask the owner first.

Use SilicaUI components for workspace controls and the equivalent SilicaUI classes on plain HTML account forms. Define shared theme values in `src/silica.css`. Keep page layouts and workflow-specific geometry in the page stylesheets. See [ADR-003](docs/00-governance/ADR-003-DESIGN-SYSTEM.md).

## Code and data

- Use Docker Desktop and localhost for current development and testing. Deployment timing is a separate owner decision. Use Better Auth for interactive authentication and derive actor IDs from its server-validated session. Let Better Auth handle password hashing. Keep credentials and request bodies out of logs, fixtures and audit events. See [ADR-002](docs/00-governance/ADR-002-LOCAL-AUTH.md).

- Keep definition validation deterministic and free of I/O. Put authorization, state changes and audit writes behind kernel commands. Keep identity verification at the trusted host boundary. Public endpoints must supply a verified principal and authorized tenant.
- Scope every persisted relationship and query to a tenant. Test with the restricted application database role, overlapping actor IDs, and a reused connection. Keep database-owner credentials in local fixture and migration tooling.
- Pin every execution to a published version. Validate again on publish. Reject unsupported graph semantics. Use revision preconditions for edits and stable command keys for replay.
- Commit the cursor, work item, local effects and audit event together. Keep network calls outside database transactions. Specify deduplication, failure handling and recovery before adding an external effect.
- Use versioned migrations and test upgrades against waiting runs. Keep integration contracts vendor-neutral. Follow the [WizeLens boundary](docs/05-integrations/WIZELENS-CONNECTION.md).

## Evidence and delivery

Use the [root quickstart](README.md). A change affecting the kernel needs strict type checking, its normal command or worker path, negative authorization tests where relevant, and recovery evidence when persistence changes. Keep fixtures identifiable and isolated from customer data. Update the milestone with test results, limitations, and the next dependency. The [quality strategy](docs/07-delivery/QUALITY-STRATEGY.md) and [release review](docs/templates/RELEASE-REVIEW.md) govern wider rollout.
