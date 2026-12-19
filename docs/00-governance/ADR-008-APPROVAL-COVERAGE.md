# ADR-008: Approval coverage and explicit unsuccessful outcomes

**Status:** Proposed  
**Date:** 2026-12-12  
**Owner:** Product and engineering

## Context

An approver can be absent while new requests arrive. A missed deadline may call for escalation or a final decline. A provider who cannot secure a license needs to stop fulfillment without sending the next success notification.

## Considered options

- Rely on individual handoffs. This avoids scheduling but leaves new approvals with an absent manager.
- Grant a second manager permanent authority. This broadens access and leaves responsibility unclear.
- Give one eligible manager time-limited responsibility. This adds recovery and expiry checks but preserves a single decision maker.
- Leave every overdue decision open, or always decline. Either uniform rule would prevent authors from representing both cases.

## Decision

Propose opt-in coverage between managers and keep individual delegation. Store a private scheduling reason and expose a separate optional decision explanation to the requester. An approval can have one responsible manager at a time. Reject chains, overlapping outgoing assignments and self-approval. Preserve completed decisions and subsequent explicit handoffs.

Keep notification and continued waiting as the default for an overdue approval. An author can publish a deadline with a specific automatic decline outcome. Record expiry separately from any human decision. Allow a manual fulfillment provider to report unavailable access using a short list of requester-safe outcomes. Stop the workflow before its next success step.

For unanswered work, permit one explicit reminder per pending question. Allow the assigned provider to withdraw an unnecessary question and resume the clock. Preserve the requirement for an affirmative requester decision on a proposed resolution. Automatically interpreting silence as consent would record an unsupported outcome.

For false alarms, reuse the existing manager withdrawal review. A responder reports a suspected false alarm on a signed workflow with a signal step. A manager confirms or declines it. Treating a false alarm as a recovery would misstate what the monitor reported. Requiring a manager adds one review and lets them check completed effects before closing the request.

## Consequences

Migrations 044-048 add coverage, decision explanations, terminal event handling, question follow-up timestamps and a flag for false alarm reviews. The worker reconciles coverage and deadlines after interruptions. Temporary access expires even if reconciliation is delayed. A manager may cover several absent managers. Test boundary contention before agreeing a customer throughput objective. Optional outcomes change published behavior only when configured or chosen by an authorized provider.

These choices require review by the product owner. Multiple approvers, regulated signatures, reversing a previous grant and automatic licensing or budget decisions remain separate decisions.

## Verification

Exercise pending and new work, overlap, self-approval, role changes, cancellation, expiry, late decisions, worker downtime, visible explanations, denied commands, blocked success steps and restore. See [coverage tests](../../test/approval-coverage.test.ts), [fulfillment tests](../../test/coordination.test.ts) and [Edge walkthrough](../../scripts/browser-test.mjs).
