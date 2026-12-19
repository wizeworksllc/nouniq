# Security, privacy and governance baseline

**Status:** proposed controls; not a compliance attestation.

## Identity and access

- SSO/OIDC/SAML support strategy must be selected by target segment.
- Least-privilege RBAC with scoped ABAC conditions for department, service, noun type, data sensitivity and work responsibility.
- Tenant isolation enforced in data queries, storage keys, queues, caches, search and event processing.
- Privileged operations require step-up auth or additional approval where justified.
- Service accounts have scoped permissions, short-lived tokens where possible and revocable credentials.

## Data protection

Classify PII, HR, security incident and confidential attachment data; encrypt in transit and at rest. Minimize retention of copied source-system data. Provide configurable retention schedules, data export, secure disposal and legal hold processes as requirements are validated.

## Workflow security

- Gate workflow publication on authorization, permissions and policy validation.
- Never allow arbitrary unreviewed code execution in tenant workflow nodes.
- Sandboxed expressions with resource limits; SSRF and webhook URL protections.
- Protect against approval self-dealing, privilege escalation and cross-tenant action execution.
- Every policy evaluation and override is explainable and audited.

## Integration controls

Secret vault, rotation, least-privilege API scopes, webhook signatures/timestamps, nonce/replay handling, IP restrictions where useful, outbound destination controls, rate limits and payload redaction.

## Enterprise evidence

Audit should cover actor, action, entity, before/after or diff, time, tenant, reason, source, correlation and authorization basis. Sensitive audit access must itself be logged. Backups/restore, penetration testing, dependency checks and incident response should be formal release gates.

## Verification plan

Threat modeling for request intake, approval, workflow injection, external triggers, user impersonation, attachment parsing, email spoofing, API authorization and data exfiltration. Test horizontal/vertical access failures and tenant breakout as release blockers.
