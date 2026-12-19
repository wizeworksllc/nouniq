# ADR-009 · Team routing and personal queue views

**Proposed for product and engineering review**  
December 12, 2026

## Context

A manager can route general intake to a provider. A request may need the first available member of a team, or a provider may discover that a different team is responsible. The new owner needs instructions and evidence. The previous owner must lose task access. People also need a quick way back to their own recurring searches.

## Considered options

- Direct personal assignment gives a known owner immediately. It requires the manager to choose a person even when a team can handle the request.
- Unrestricted transfers could override a published team or an assigned specialist performing a reversal.
- Queuing explicitly triaged tasks preserves the workflow author's choice and allows the team to claim work.
- Sharing query results would require additional permissions, expiration, and a policy for storing copies. Private filters can use the existing read paths.

## Decision

The implementation allows a workspace manager to choose a staffed team only when the pinned version defines manager triage on the current step. General intake uses that step. Withdrawal verification and dedicated return work keep their own routing rules. A transfer releases the previous provider, advances the assignment revision, adds an internal note, records the old and new team and queues notices in one transaction. Claim, release, membership changes and transfer use the same workspace lock. A retry of the same command with identical inputs returns its original revision. A new command based on an obsolete revision fails.

A team member can see the workflow, team, task reference, priority and due date before claiming. Only the assigned provider and managers can view the internal handoff. The requester sees the change in responsibility. No instruction text goes into the team transfer audit event. A team transfer counts against the team sending work out. Claims stay with the team that claimed the work.

Saved views are scoped to workspace, person and role. Each role can store up to 30 active views per person. Search terms and names can be sensitive. The event records the role, view identifier and revision. PostgreSQL row security isolates the saved filters by person and workspace. The command verifies the current role. Applying the view runs the usual authorized query. Removing it clears the stored name and filters and retains its identity and revision for retry protection.

## Consequences

The manager still needs an eligible team. Team membership and staffing remain under People. A recipient who already received a lawful notification may keep that email. Superseded queue notices are excluded from later dispatch and the current inbox. A transfer cannot retract information already read. Private filters are included in protected database backups and workspace exports. The owner must define retention and legal holds before operational use. Cross-team authority for fixed workflows remains a separate policy question.

## Verification

[Team transfer, concurrency preconditions and paging](../../test/team-triage.test.ts) · [Fixed team routing and claim races](../../test/organization-routing.test.ts) · [Role revocation and private filters](../../test/saved-views.test.ts) · [Browser checks](../../scripts/browser-test.mjs)
