# External systems and adapter contracts

## Adapter requirements

Each adapter documents auth mode, scopes, source of truth, supported operations, schema mapping, retry semantics, error taxonomy, idempotency, rate limits, tenant ownership, privacy, maintenance owner and version support.

## Supported action classes (proposed)

- **Monitoring:** create/correlate incident signal.
- **Identity:** request or remove user access, subject to approval and verification.
- **Messaging:** route approved notification and capture replies.
- **Assets:** read inventory and register assignment/repair work.
- **HR:** ingest new hire or role change safely.
- **ITSM interoperability:** sync selective requests/incidents without duplicating ownership.

## Ownership conflicts

For each field, declare master system and allowed writers. Avoid two-way sync for ambiguous lifecycle states. Prefer explicit mapping tables over heuristic matching.

## Adapter quality gate

Contract tests against fixtures; sandbox integration tests; credential rotation; failure injection; duplicate/out-of-order events; load/rate limiting; operator diagnostics; migration/version compatibility and removal procedure.
