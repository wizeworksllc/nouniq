# ADR-004 · Provisioning and integration boundaries

**Date** · 2026-12-12  
**Owner** · NounIQ platform engineering  
**Status** · Microsoft Entra is the selected first provisioning target under the owner's delegated choice. Gateway protocols and operational defaults are implemented for evaluation. Enterprise-wide credential custody and provider commitments remain open.

## Context

A software request needs a verifiable external outcome. Requesters already sign into NounIQ with Better Auth. A directory administrator controls the tenant where access is granted. A failed grant must leave the requester and provider with a visible next action.

## Considered options

Direct account creation requires lifecycle ownership for the new identity. Group membership for an existing employee has an observable outcome and a narrower contract. Manual fulfillment remains available when a directory cannot verify membership. A general integration marketplace would introduce provider onboarding and credential-management requirements before this first journey can be exercised.

## Decision

Ship a workflow action that grants an existing Entra user membership in an explicitly configured group. Store directory object mappings per workspace. Keep directory credentials and the group allowlist in a worker-mounted file. Keep Microsoft Graph calls outside database transactions. Lease outstanding jobs, check membership before writing and verify after the write. Route unconfirmed results to a provider.

Use separate named, signed sources for generic external events and authenticated mail. Each source has a fixed workspace and identity scope. Subscribers receive versioned events through a transactional outbox. Keep all connectors optional. Scheduled and child runs use the same published graph validation, permission checks and execution records as interactive requests.

## Consequences

Operators must configure each external destination and grant the correct authority there. A membership already held by an employee is a successful fulfillment. Automatically reversing a grant would require evidence of its previous owner and a policy for shared access. Store signing keys separately for each direction. Delivery is at least once and receivers deduplicate by delivery ID. A workspace may continue using provider tasks when an integration is unavailable.

## Verification

The directory contract test exercises an independent HTTP receiver. Integration tests cover duplicate requests, early signals, authorization, lost responses, email reply correlation and stable webhook replay. The four-account browser walkthrough follows a grant without a tenant connection through delegated approval, fallback fulfillment and requester notification. Live Microsoft tenant, organizational mailbox and real monitoring-provider acceptance require authorized environments. [Contracts and rehearsals](../07-delivery/INTEGRATIONS-AND-RECOVERY.md)
