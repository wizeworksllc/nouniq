# Architecture decisions requiring ADRs

Before substantive implementation, write and accept ADRs for:

1. Backend language/framework and supported client technology.
2. Relational persistence and workflow graph representation.
3. Event broker and transactional outbox/inbox implementation.
4. Workflow engine build-vs-buy decision, including long-running execution durability.
5. Multi-tenancy strategy and isolation verification.
6. Identity, SSO and service credential models.
7. Encryption/key management, audit immutability and retention.
8. Attachment/object storage and malware scanning.
9. Search/analytics projection architecture.
10. Public API versioning and connector deployment model.
11. Deployment topology, backup/DR and incident operations.
12. Support policy for AI assistance and tenant-provided providers, if any.

Each decision needs a rationale, alternatives, cost, failure modes, security implications and measurable proof. This file intentionally does not invent finalized stack choices.
