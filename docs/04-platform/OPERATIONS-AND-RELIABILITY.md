# Operations, observability and incident response

## Service reliability goals

Establish measurable SLOs during pilot. No published uptime/performance promises are defined yet. Monitor request submission, workflow progression, human task creation, notification delivery, connector latency and queue backlogs.

## Required telemetry

Trace/correlation IDs linking API requests, workflow execution/step IDs and integration attempts. Metrics for queue depth, step lag, retries, DLQ, stuck timers, outgoing webhook delivery, tenant throttling, error budgets and audit-pipeline health. Structured logs must redact secrets and sensitive data.

## Runbooks required before production

The [Docker Desktop runbooks](../07-delivery/OPERATOR-RUNBOOKS.md) cover these scenarios. Customer incident ownership, live alert routing and recovery objectives still require operational acceptance.

1. Execution appears stuck.
2. Duplicate webhook or email creates repeated work.
3. Integration is unavailable or credentials have expired.
4. Queues/backlogs grow and workflow timers lag.
5. Tenant authorization anomaly or suspected data leak.
6. Notification delivery degradation.
7. Restore test and selective recovery after deployment.
8. Workflow version rollback and stuck-run remediation.

## Backup and disaster recovery

Specify RPO/RTO only after architecture and customer commitments are agreed. Back up definitions, executions, conversations, audit, secrets metadata and attachments according to policy; verify restore and recovery with rehearsals. Audit/event restoration needs explicit consistency checks.

## Deployment discipline

Schema migrations must be compatible with in-flight executions. Feature flags per tenant for risky nodes/integrations; staged rollout, canary health signals, dependency version pinning, rollback exercises and security scanning.
