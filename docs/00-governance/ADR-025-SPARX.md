# ADR-025 Deploy NounIQ on Sparx

**Status** Accepted for the target, domains and integration deferral. Infrastructure sizing is an engineering choice subject to review.

**Date** 2026-12-18

**Owner** NounIQ product owner

## Context

The owner directed a release to Sparx AKS using nouniq.com and www.nouniq.com and deferred Entra integration.

## Considered options

An independent cluster would isolate ingress and scheduling at higher operating cost. Sharing the existing product database would couple credentials, maintenance and restore operations. A separate managed server with shared compute allows independent database recovery.

## Decision

Use a dedicated namespace on Sparx, a private PostgreSQL 18 server, a product vault, an Azure container registry and the existing Caddy ingress. Serve the application at the apex and redirect www. Keep Better Auth and separate the database owner, application and authentication roles.

## Consequences

The registry and database incur recurring charges. A single-zone burstable database limits capacity and availability. The shared ingress still depends on one disk node. The operator manages the isolated Terraform state and the product release independently of the shared pipeline. Never copy test credentials or seed data into this environment.

## Verification

Use the [release procedure](../../deploy/README.md) to check rollout, negative authorization, database isolation, Chrome, public DNS, certificates and redirect behavior.
