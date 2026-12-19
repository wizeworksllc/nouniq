# ADR-016 - Customer drafts, team assignments and receipt recovery

**Proposed**  
December 18, 2026  
Engineering and operations

## Context

A public service can ask questions beyond the two that describe a ticket. Customers can need time to gather answers. Managers need a safe way to distribute work, identify requests awaiting a response and recover from a failed step without repeating successful work.

## Considered options

Publishing all service fields automatically could expose internal labels and directory references. Browser storage can leave answers on a shared machine. Automatic allocation could move work without a staffing review. Restarting a parent workflow could repeat successful operations. Counting every unanswered prompt as an abandoned request would inflate that measure.

## Decision under review

- Keep the first two text fields for subject and detail. Require the administrator to review additional labels, choices and conditions on the selected published version. Use separate public field identifiers. Recheck the service at submission. Keep references, prefill and non-human steps outside this public route.
- Store one draft per tenant, verified portal identity and topic. Use row security and a revision check. Require an explicit save and exclude files. Consume the draft and create work in a single transaction. Earlier portal revisions remain readable by their author, who can copy answers into a new form or discard the old draft.
- Let managers preview up to 50 assignments to a team at a time. Respect priority, deadline and time in queue. Choose the member with the lowest fraction of occupied slots. Break ties by name and actor ID. Only positive allocations count. A workspace write lock protects recomputation and all assignment changes on apply. Existing manual claims and assignments retain their rules.
- Allow managers to retry only the blocked receipt named by an administrator in a pending review. Check the family snapshot, reuse the delivery ID and record the decision and retry together. Closing failed work still requires a verification plan. A retry keeps work open.
- Report confirmed closures without a reply only when a manager accepted a review tied to that question. Show pending questions separately. Use UTC reporting dates. Exclude message bodies and answers from this report.

## Consequences

A portal revision can invalidate a draft after a cosmetic edit. Drafts are part of restricted workspace backups. They currently stay until discarded or consumed. An expiration policy and disposal process still need review. Assignment capacity applies per team. It does not predict shift availability or task duration. Recovery depends on the receipt receiver honoring the existing idempotency contract. Other effects still require their own reconciliation rules.

See the [operations guide](../07-delivery/OPERATIONS-062.md).
