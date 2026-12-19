# ADR-018 - Recovery, team qualifications, retention and service calendars

**Status** Proposed  
**Date** 2026-12-18  
**Owner** NounIQ platform team

## Context

A single service can have separate support and fulfillment hours. Not every team member can perform every task. Several branches may fail in the same workflow. Private drafts and file content can outlive their operational purpose.

## Considered options

- Replaying the entire workflow simplifies operator actions but risks duplicate effects and approvals.
- Ranking skills as preferences allows work to go to someone missing a required qualification.
- Automatically purging records at a global age makes retention simple to operate but could remove records before a workspace has reviewed its obligations.
- Keeping one calendar for all targets makes priority reports simpler but misrepresents services that answer after hours.

## Decision

Keep retry authority in a manager review. Lock the affected family, require a current preview and enqueue only supported blocked actions. A blocked launch must have no children at that step. Retried receipts keep their identifiers. Record a single decision and per-action evidence. Provider-specific reversals still need explicit reconciliation.

Pin required skills to each team task. Intersect them with current team qualifications for publication, queue access, assignment notifications, direct assignment and dispatch. Select only providers matching all skills. A membership or skill edit invalidates relevant dispatch previews. A skill edit alone leaves work already in progress with the previous owner.

Keep workspace cleanup disabled by default. Each workspace can set ages, preview a bounded batch and explicitly approve permanent removal. Use a narrowly scoped database function for private drafts, with counts and a digest as output. Include policy changes in isolated recovery checks.

Save independent response and resolution clocks with the request. Preserve existing single-calendar behavior when no override exists. An optional priority setting counts all hours on both calendars. Preserve response priority at the time of the first response and continue to use current priority for resolution.

## Consequences

No new background deletion, deployment or live integration is needed. Administration requires consistent skill vocabulary and periodic review of work in progress. Staff must inspect unmatched tasks, revisit large queues and approve additional cleanup batches. Approval and retry do not guarantee a downstream provider will succeed. Backup retention, legal obligations and live reversals remain separate operational decisions.

## Verification

See [service operations tests](../../test/service-operations.test.ts), [workspace recovery](../../test/workspace-archive.test.ts), [portal](../../scripts/browser-portal.mjs), [dispatch](../../scripts/browser-fallback.mjs) and [routing](../../scripts/browser-test.mjs). Repeat after any change to queue matching, launch validation, retention eligibility or service reporting.
