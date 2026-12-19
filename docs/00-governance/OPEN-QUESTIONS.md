# Open questions and decision backlog

These questions are intentionally unresolved. Do not silently treat any proposed answer as final.

## Market and commercial
- Who signs the first contract: CIO, IT manager, operations leader, or MSP?
- Is the launch an internal service product, a broader business orchestration product, or both with one focused initial buyer?
- Which geography, regulated-industry restrictions, and data residency promises apply?
- Are agents, requesters, workflow executions or organizations the commercial unit?
- Should unlimited requesters be a commercial differentiator? Validate cost and abuse exposure first.

## Product
- Review the implemented opt-in administrator model for custom record types. Confirm schema-author roles, field-level privacy and breaking migration policy. [Workspace record decision](ADR-006-WORKSPACE-RECORDS.md)
- Should workflow templates, customer-authored subworkflows, and reusable approvals ship in first release?
- Which default request types are necessary for a real pilot?
- Is external customer support a second-stage product or a first-class first release use case?
- Should AI assistance exist at launch? If yes, can customers opt out and choose providers?
- Do approvals require delegation, dual control, and e-signature in the target industries?
- Which language/localization requirements are launch gates?

## Engineering and governance
- Local authentication uses Better Auth (D-013). Revisit cloud, customer federation and key management when deployment enters scope.
- Define tenant isolation, read replicas, partitioning, archival, and retention requirements.
- Define maximum workflow duration, concurrency, fan-out, and allowed recursion.
- Decide between at-least-once execution plus idempotency and stronger execution guarantees.
- Define audit immutable-store strategy and restore / replay boundaries.
- Choose search, analytics, notifications and attachment storage implementations.
- Define API auth, OAuth scope model, rate limits, and integration marketplace governance.

## Brand and launch
- Obtain the editable vector master of the approved mark; the attached brand board alone is raster.
- Verify exact color values against the board and approve final design tokens.
- Confirm whether the wordmark on the brand board is final artwork or still needs vector refinement.
- Perform clearance for NounIQ and similar marks in relevant jurisdictions and software classes.

## Validation gates
- Conduct recorded usability tests in all four roles.
- Benchmark 5 core workflows on at least two competing systems with matched tasks.
- Secure design partners before committing an enterprise feature set.
