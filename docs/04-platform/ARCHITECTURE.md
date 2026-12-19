# Reference architecture

**Status: proposed; stack unselected.** NounIQ must not inherit a stack solely because other WizeWorks applications use it.

```mermaid
flowchart TB
  subgraph EX[Experience]
    REQ[Requester portal] --- AG[Provider workbench]
    MG[Manager workspace] --- AD[Admin + builder]
  end
  EX --> API[Authenticated application API / BFF]
  API --> SV[Services + intake]
  API --> WO[Work items + conversations]
  API --> GD[Governance, identity, policies]
  SV --> EV[Durable events / command queue]
  WO --> EV
  EV <--> ENG[Versioned workflow execution engine]
  ENG --> N[Context / nouns and relationships]
  ENG --> ACT[Human tasks and integration action workers]
  ACT --> CON[Connectors and outbound webhooks]
  EV --> AU[Audit + operational events]
  EV --> AN[Analytics projections / search]
  CON <--> EXT[WizeLens, ITSM, HRIS, IAM, cloud tools]
```

## Logical components

1. **Identity and tenancy:** authenticate humans and integrations; enforce tenant isolation.
2. **Service registry:** published service forms, permissions, entry routing and version references.
3. **Workflow registry:** validated immutable versions and provenance.
4. **Engine:** durable execution state, schedules, retries, human waits and compensation policy.
5. **Work orchestration:** tasks, approvals, queues, conversations, ownership and SLAs.
6. **Context store:** typed nouns, links, provenance and visibility rules.
7. **Integration gateway:** credentials, webhooks, connector adapters, quotas, observability.
8. **Audit and analytics:** authoritative audit trail and derived read models.
9. **Operations:** health, dead letters, manual recovery, backups, tracing and alerting.

## Implementation guidance

Choose transaction boundaries before selecting a queue. Use transactional outbox/inbox or equivalent to avoid database/event divergence. Execution workers must be safe under duplicate delivery. Use asynchronous processing for slow external calls; UI reports queued vs done truthfully.

## Architectural boundaries

- Eventual consistency is acceptable for analytics, not authorization decisions.
- Cross-tenant event delivery and data leakage are release-blocking failures.
- Workflow graph data should be portable, versioned, and structurally validated.
- WizeLens is one optional connector, never a required internal subsystem.
