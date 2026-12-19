# ADR-023 - Service updates and suggested intake

**Status** Proposed  
**Date** 2026-12-18  
**Owner** NounIQ platform team

## Context

A requester may describe the same problem as hundreds of colleagues during a service interruption. An internal workaround may reveal details that are inappropriate for the external support portal. A request can also contain confidential files and notes.

## Considered options

- Publishing the same knowledge to both audiences simplifies editing and risks disclosing internal guidance.
- Automatically converting a general request to a service request would require guesses about which fields, files and people may receive the original information.
- A separate internal publication history and an explicit draft handoff allow both decisions to be reviewed.

## Decision

Managers publish workspace guidance against a published service. The requester feed and reactions use current catalog eligibility, including self-approval restrictions. Guidance follows the service across versions. Only the newest revision determines visibility. The application distinguishes scheduled, active and expired windows using database time. Resolved notices stay visible for seven days. Withdrawal is permanent.

Following is an in-app preference. Feedback is counted once per reader against the revision seen. Managers see aggregate feedback. A new revision resets the rating and marks the update unread for followers. The workspace archive retains the full publication and response histories.

The title matcher uses the eligible catalog, example phrases and visible guidance. The requester decides whether to save their original draft and open a separate service draft in one transaction. Only the destination service's own prefill rules apply. Both drafts remain private. Submission is a separate action.

## Consequences

Managers must maintain guidance when the service changes. Feedback totals can include past readers whose access has since changed. Withdrawal removes requester visibility and preserves manager history. Current retention controls do not purge these histories. The product owner can set an independent lifetime and review policy later. This decision does not authorize public syndication or external alerts.

## Verification

The service operations tests exercise stale writes, replay, visibility windows, tenant separation, loss of access, draft recovery and rollback. Workspace transfer checks publication and feedback recovery. The acceptance walkthrough exercises both roles, both themes and narrow screens.
