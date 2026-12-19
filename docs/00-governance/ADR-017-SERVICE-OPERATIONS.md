# ADR-017 - Service time, request privacy and recovery

**Status** Proposed  
**Date** 2026-12-18  
**Owner** NounIQ platform team

## Context

A manager needs to route cases before a provider takes responsibility. Some answers would disclose information outside that purpose. Waiting for the requester can also affect how a team measures a service. A recovery copy may predate a hold or an intentional removal.

## Considered options

- A single global lifetime and one service calendar simplify administration but change existing commitments.
- Suppressing details in the browser alone sends the data outside the intended audience.
- A new execution state for every closure would change consumer contracts. Storing a reason separately preserves existing integrations.
- Comparing only account roles during recovery misses changes to saved content and active work.

## Decision

Pin calendar and reply settings when work starts. A main-request question can suspend an unexpired resolution allowance. Keep first response and task policy independent. Use the same working windows to count and spend time.

Make portal expiry and answer restriction explicit choices. Filter restricted answers at the query boundary. Require a current file fingerprint, revision, administrator and closed, unheld work for disposal. Keep digests for replay and a fixed reason for audit. Preserve the execution state and record a closure category from a linked decision.

Compare selected recovery groups inside the databases before isolated activation. Report changed groups without listing confidential values. Require a fresh export when they differ.

## Consequences

New settings do not rewrite existing intake or promises. Database operators and backups still need separate controls. A digest can reveal whether a known value matched. Snapshot checks cost a scan of the compared data and cannot replace a write freeze for a live migration. A paused deadline is unknown until a reply or withdrawal of the question.

## Verification

Use the [operations checks](../../test/operations.test.ts), [routing checks](../../test/service-routing.test.ts), [upgrade](../../test/upgrade.test.ts), [archive rehearsal](../../test/workspace-archive.test.ts) and [browser walkthrough](../../scripts/browser-portal.mjs). Revisit before changing default lifetimes, covering child waits or activating across identity namespaces.
