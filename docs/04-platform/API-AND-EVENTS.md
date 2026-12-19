# API and event contracts

The signed source API publishes a machine-readable contract at `GET /api/v1/openapi.json`. A request source can discover its eligible pinned form, submit a request, link a related event, deliver a signal and read the outcome. A configured mail gateway can submit a verified message or reply. [Implemented OpenAPI contract](../../src/source-api.openapi.json) · [Signing and replay](../07-delivery/INTEGRATIONS-AND-RECOVERY.md)

The broader resource paths below are proposals. NounIQ currently serves interactive role-based operations through the session-authenticated workspace API.

## API principles

Versioned OpenAPI, tenant-scoped auth, JSON schema validation, cursor pagination, consistent errors, optimistic concurrency for edits, idempotency keys for create/trigger operations, documented rate limits and non-breaking evolution rules.

## Illustrative resources

| Method / path | Operation |
|---|---|
| `GET /v1/services` | Discover eligible published services |
| `POST /v1/requests` | Submit request / start linked execution |
| `GET /v1/requests/{id}` | Get requester-safe view |
| `GET /v1/work-items` | Get authorized work queue |
| `POST /v1/work-items/{id}/complete` | Complete human task |
| `POST /v1/approvals/{id}/decisions` | Approve/reject with explicit authority |
| `GET /v1/workflows/{id}/versions` | Inspect authorized definition history |
| `POST /v1/workflows/{id}/publish` | Publish validated draft |
| `POST /v1/executions` | Start authorized execution |
| `GET /v1/executions/{id}` | Inspect run at permitted detail |

## Event envelope

```json
{
  "eventId": "evt_example_001",
  "eventType": "workflow.step.completed",
  "schemaVersion": "1.0",
  "tenantId": "tenant_example",
  "occurredAt": "2026-12-11T00:00:00Z",
  "subjectId": "exec_example",
  "correlationId": "corr_example",
  "causationId": "evt_example_previous",
  "producer": "nouniq.workflow-engine",
  "data": {"stepId": "manager_approval", "outcome": "approved"}
}
```

## Outbound webhook rules

Sign body + timestamp, rotate secrets with overlap, retry delivery with backoff and dead-letter visibility, document ordering as non-guaranteed unless explicitly engineered, and publish replay/idempotency guidance. Never deliver fields not authorized for the integration.

## Errors

Use stable machine-readable codes with localized human descriptions and correlation IDs; distinguish validation, permission, conflict, stale version, throttling and external dependency failures.
