# Integration strategy

## Principle

**Integration without dependency.** NounIQ and WizeLens must be first-class independent products. Connect openly to WizeLens, competing observability tools, IAM, HRIS, inventory, collaboration and external ITSM systems.

## Integration mechanisms

- REST/OpenAPI for stateful resource operations.
- Signed webhooks for push events, with documented retries and ordering limits.
- Event subscriptions / durable delivery where justified.
- Admin-configured connectors with scoped credentials, mappings and health status.
- Optional MCP interface for AI agents that work on tickets, with a manager who checks their words. See [Connect an AI agent](AGENTS.md). Customers do not have to use AI.

## Connector lifecycle

Discover → authorize → configure mapping → test in sandbox → activate → monitor → rotate credentials → suspend/delete. Require scope previews, consent and least privilege.

## Inbound event safety

Authentication, source authorization, schema versioning, deduplication keys, quotas, validation, redaction and loop prevention. Do not allow untrusted integrations to bypass approval policies.

## Outbound event safety

Tenant-scoped permissions, signed deliveries, retry limits, failure queues, idempotency hints and minimal payloads. Map external statuses to internal outcomes carefully.

## Candidate classes (not launch commitments)

Microsoft Entra / Okta; Azure Monitor / Datadog / Grafana; WizeLens; Slack/Teams; Jira/ServiceNow/Freshservice; Microsoft 365 / Google Workspace; HRIS/payroll; hardware/asset systems; procurement and document systems.

## Acceptance

A connector can be disabled without blocking unrelated workflows; failures are visible, resumable when safe, and do not produce silent false completion.
