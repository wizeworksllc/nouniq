# Shared vocabulary

**Noun:** A business entity or context, such as a person, location, asset, or process. Not every noun is an automatically executing workflow.

**Service:** A published way to request an outcome, with eligibility, visibility, form policy, fulfillment workflow, owner, and service expectations.

**Workflow definition:** Versioned blueprint of steps, branches, actions and outcomes.

**Workflow execution:** Durable run of one published workflow version for a specific trigger and context.

**Work item:** Human-actionable unit of work; may include task, approval, review, investigation, and fulfillment.

**Request:** User-facing representation of an intended outcome; may link to an execution and multiple work items.

**Incident:** Record of interruption, degradation or threat to a service, usually with severity, response policy and linkage to correlated events.

**Event:** An immutable or auditable occurrence emitted by a system, user, connector, or execution.

**Trigger:** A configured condition or entry point that starts an execution.

**Outcome:** Business result of a workflow, separate from the technical status of execution.

**Context graph:** Relationships among nouns, services, requests, work items and executions; an architectural concept, not necessarily a graph database.

**SLA/SLO:** Contractual service level agreement / internally targeted service level objective; must not be used interchangeably.

**Tenant:** Isolation boundary for one customer organization; departments and teams exist within a tenant.

**Idempotency:** Safely receiving or executing repeated inputs without unintended duplicate effects.

**Human-in-the-loop:** Work requiring a person’s decision or action while automated steps retain traceability.

**WizeLens:** Independent observability product that can optionally send signals or exchange incident context through an integration.
