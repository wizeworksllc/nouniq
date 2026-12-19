# ADR-001 · Local workflow kernel and production recommendation

**Date** 2026-12-11  
**Decision owner** NounIQ product owner  
**Status** Implemented for local development at the owner's direction. Production ratification of the deployment, isolation model and execution guarantees is open.

## Context

The later [localhost authentication decision](ADR-002-LOCAL-AUTH.md) supersedes the identity-provider selection step for development. The deployment recommendations below are historical options outside the current work plan.

The kickoff establishes versioning, durability, human work, tenant isolation and auditable transitions as kernel requirements. The initial directory contained 50 documentation, example and brand files, including templates, reference tokens and two raster assets. There was no application, migration, package manifest, test runner, CI configuration or Git metadata. The adjacent WizeWorks helpNINJA manifest includes React and pg. That overlap reduces the cost of familiar tooling. The transaction boundary below is the reason to choose PostgreSQL.

## Recommendation and alternatives

| Area | Recommended starting point | Cost or alternative |
|---|---|---|
| Application | TypeScript on Node, one modular codebase, an authenticated HTTP process and a separately runnable worker. React and TypeScript for the four web experiences, with an accessible list editor alongside the graph. | Fewer deployments and a shared definition language. Independent services add versioning and distributed coordination costs. Revisit if team ownership or load warrants a split. HTTP framework and graph library remain open. |
| Storage | PostgreSQL relational keys for tenants, versions, runs, tasks and events. Snapshot validated graphs in JSONB and pin each run to its publication. | Joins and transactions make invariants inspectable. A document database or separate graph store adds another consistency boundary. Large graphs need measured limits. |
| Execution | Claim ready rows with short transactions and SKIP LOCKED. Commit local effects, cursor, work item and history together. For future network actions, atomically enqueue an outbox record, perform the call with a stable effect key and reconcile ambiguous responses. | Polling and index churn cost database capacity. NounIQ owns timers, fairness, retry budgets and recovery tools. Compare a graph interpreter on Temporal before adding long waits, fan-out or complex compensation. A broker can decouple delivery later. [PostgreSQL locking](https://www.postgresql.org/docs/current/sql-select.html) and [Temporal workflows](https://docs.temporal.io/workflows). |
| Isolation | Tenant-scoped foreign keys, server-derived tenant context, transaction-local scope, forced row-level security and an application login without owner or bypass privileges. Enforce actor, role and assignment in commands. | Shared storage requires negative tests and constrains individual tenant restore. Dedicated databases improve physical separation at a provisioning and migration cost. Review with pilot buyers. [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html). |
| Identity | Verified OIDC subject mapped to membership, with explicit tenant selection and per-command authority. Use separately provisioned service principals for workers. | Federation, revocation timing, step-up and team/delegated approval rules require owner and pilot input. Local fixtures exercise authorization with trusted actor IDs. |
| Operations | Containerized API and worker against managed PostgreSQL if the hosting decision permits. Correlate workflow and step events. Add structured redacted logs, OpenTelemetry, backlog age, dead letters, point-in-time restore and compatibility drills before pilot. | Hosted durability still requires backup verification, residency, key ownership, cost and recovery targets. Local Compose is a developer topology. |

## Boundaries

The definition registry owns draft revisions, validation and immutable publications. The runtime owns transitions and work claims. Human-work commands enforce current membership and assignment. Each successful command appends its evidence in the same transaction. Intake, catalog, noun context, reporting, and integrations can depend on these commands or authorized projections. WizeLens uses the same future adapter boundary as other monitoring systems.

The local SQL session setting is a guard against accidental unscoped access. The backend that sets it is trusted. A client with application database credentials can select a different scope. Before network exposure, require verified identity, least-privilege service credentials, tenant selection from authoritative membership and input-boundary tests. The app login lacks UPDATE/DELETE on events and published versions. Database administrators retain privileged access. Retention, tamper-evident archival and encryption key management need a separate decision.

## Verification and revisit criteria

Use the [milestone evidence](../07-delivery/KERNEL-MILESTONE.md) for isolation, transaction interruption, duplicate delivery and worker replacement. Measure queue lag, per-tenant fairness, recovery time and database load against agreed pilot concurrency and run duration. Compare a durable execution service on the same workflow if database contention exceeds the agreed budget or safe scheduling/replay exceeds team capacity. Benchmark and restore evidence precede any SLA.

## Decisions to return to the owner

1. Confirm launch tenancy, cloud, region, identity provider, isolation tier and key ownership before customer data or external sign-in.
2. Choose run duration, concurrency and fan-out limits, recovery objectives and external-effect guarantees before scheduling or connector implementation. Select the durable backend after measuring these workloads.
3. Set retention and privileged audit access, pilot service and approval/delegation policy. Choose a service contract and public API compatibility policy before exposing endpoints.
4. The proposed PRD labels email P0 while P-004 leaves launch channels open. Its five core journeys appear alongside a sixth integration scenario in USE-CASES. Use UC-01–05 as the core journeys for planning and return UC-06 to the Phase 4 adapter decision. The illustrative draft-0 JSON uses conditional edges and duplicate rejection/failure bindings. Establish a single authoritative representation in a versioned schema before importing that example. No connector or brand-vector work is required for the kernel.
