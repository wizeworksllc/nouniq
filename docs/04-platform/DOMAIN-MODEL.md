# Domain and data model

## Aggregate boundaries (proposed)

- **Tenant / department / team / membership:** operational ownership and authorization.
- **Noun type / noun instance / noun relationship:** typed context about people, places, things and process definitions or instances.
- **Service / service version:** discoverable service contract, form, published workflow ref.
- **Workflow definition / workflow version:** graph with nodes, edges, bindings, validation and provenance.
- **Execution / step execution:** run state, variables, timers, results and lineage.
- **Work item / approval / conversation:** human work and user-facing interaction.
- **Incident / request:** audience-oriented work records and correlation identities.
- **Audit event / integration event / delivery attempt:** traceable events and side effects.

## Suggested entity relationships

```mermaid
erDiagram
 TENANT ||--o{ SERVICE : owns
 TENANT ||--o{ NOUN_INSTANCE : owns
 SERVICE ||--o{ SERVICE_VERSION : versions
 SERVICE_VERSION }o--|| WORKFLOW_VERSION : invokes
 WORKFLOW_DEFINITION ||--o{ WORKFLOW_VERSION : versions
 WORKFLOW_VERSION ||--o{ EXECUTION : runs
 EXECUTION ||--o{ STEP_EXECUTION : contains
 EXECUTION ||--o{ WORK_ITEM : produces
 EXECUTION ||--o{ REQUEST : exposes
 NOUN_INSTANCE ||--o{ NOUN_RELATIONSHIP : relates
 EXECUTION ||--o{ AUDIT_EVENT : emits
```

## Essential stable IDs

Use opaque IDs for tenant, noun, service, workflow definition/version, execution, work item, request, incident, actor and external correlation. Include `tenantId` on every tenant-scoped table and event envelope; never rely on client-provided tenant filtering as the isolation control.

## Data contract discipline

- Typed variables with schema validation and explicit sensitive/redacted labels.
- Immutable published workflow versions; drafts are mutable with concurrency control.
- Append-only audit for policy decisions; derived operational statuses can update.
- Soft delete/archive with retention rules; hard deletion handled by governed process.
- Context relationships carry provenance, effective time, confidence, and access control where relevant.

## Process noun nuance

“Process” in the brand is not automatically identical to `WorkflowVersion`. It may represent a managed business process and its relationships; engineering should avoid creating recursive or ambiguous references.
