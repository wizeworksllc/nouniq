# ADR-005 · Reviewed withdrawal and staffing measurements

**Date** December 12, 2026  
**Owner** NounIQ engineering  
**Status** Implemented for evaluation. Organizational reversal and capacity policies remain open.

## Context

An employee can withdraw an equipment or onboarding request after another department has already acted. Managers also need to know how many concurrent assignments a team can handle when a provider serves several teams.

## Considered options

Immediate cancellation is quick for the requester but can conceal a partially fulfilled request. Automatically reversing every effect would require provider-specific permissions and reconciliation contracts. Counting every provider as one unit of capacity would give the same person a full allocation on each team.

## Decision

A requester submits a reason on an open root request. A workspace manager reviews its pinned children, task history and delivery attempts. Acceptance locks and rechecks the review before closing open work. An external action in flight must settle first. Closed children, receipts and audit events retain their original outcomes. A manager records a decision for the requester, including the disposition of work already performed.

Administrators can allocate concurrent task slots separately for each provider on each team. Managers see the number of open and unclaimed team tasks, eligible providers and configured allocations. A partial allocation has no load percentage. A configured zero records zero available slots. Direct individual assignments do not consume a particular team's slots because they carry no team attribution.

## Consequences

Human review introduces a wait while fulfillment can still proceed. A changed review requires a refresh. Directory revocation, stock returns and financial refunds require separate operational authority. Staffing is a declared limit on concurrent work. Work duration, shift scheduling and effort forecasting need their own measures.

## Workspace access

Suspending a member revokes the workspace roles captured at suspension. Team allocations and reporting lines are removed. An open team task returns to its queue and an individually assigned task returns to manager triage. An administrator can route a missing approval to an eligible manager other than the requester. Restoration reinstates the recorded roles. Administrators explicitly configure team and reporting relationships again. Other workspaces and the account's Better Auth sign-in have separate lifecycles.

A workspace-scoped lock serializes access changes with commands and invitation redemption. The application role can invoke a restricted database function for suspension and restoration. The database function protects administrator and worker memberships. [Access regression](../../test/member-access.test.ts)

An administrator can grant or remove the requester, provider and manager roles of an existing member. A revision check protects concurrent changes and an audit entry records the reason and both role sets. The service protects self, administrator and worker roles. Removing provider or manager authority releases the affected work. Suspending the member handles removal of their final role.

## Verification

The withdrawal suite checks stale decisions, in-flight deliveries, child work, authorization, replay and requester-visible outcomes. The team routing suite exercises concurrent claims, allocation changes and membership removal. Browser acceptance follows the requester, administrator and manager entry points. [Withdrawal tests](../../test/withdrawal.test.ts) · [Team tests](../../test/organization-routing.test.ts) · [Browser walkthrough](../../scripts/browser-test.mjs)
