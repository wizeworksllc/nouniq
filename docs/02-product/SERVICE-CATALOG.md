# Services and catalog design

## Definition

A **service** is a discoverable promise of an outcome, connected to a workflow and governed by eligibility, ownership, forms, policy, service hours and communication behavior.

## Minimum fields

`serviceId`, `tenantId`, `slug`, `title`, `summary`, `ownerTeamId`, `eligibilityPolicy`, `intakeSchema`, `workflowDefinitionId`, `publishedWorkflowVersion`, `visibility`, `serviceHours`, `slaPolicyId`, `createdAt`, `updatedAt`.

## Principles

- Requester sees outcomes like “Get laptop” or “Fix printer,” not category trees.
- Search and intent matching must resolve to a service or human triage with visible confidence.
- Ask questions progressively; default from known, authorized user/asset context.
- A service is only published after workflow, permissions, owner and fulfillment paths validate.
- Departments may own services, while tenant security policies remain centralized.
- Version catalog text/form independent of the running execution where appropriate.

## Template examples

`Report an issue`, `Request software`, `Request equipment`, `Onboard employee`, `Facilities repair`, `Access review`. Each requires a real ownership and exception path, not only a happy path.

## Governance

Require service owner, last reviewed date, visible retirement/deprecation plan, and analytics for abandonment and successful outcomes. Duplicate services and overlapping names should be identified during administration.
