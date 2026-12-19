# ADR-014 | Service routing, review and recovery

**Proposed for engineering, operations and privacy review**  
December 17, 2026

## Context

A published definition can outlive a team, a service policy or a particular provider. A support topic can accept external information. An email can arrive after work moves. A blocked provider call can have succeeded before its response was lost.

## Considered options

Requiring a team for every workflow would make personal and standalone automation depend on team setup. Binding external forms to the entire employee catalog would allow a topic to invoke privileged workflows. Retrying every failure can repeat fulfillment. Reopening an old execution could also rerun an irreversible action.

## Implementation under review

- An administrator publishing an active catalog service takes responsibility when no team is configured. A missing review defaults to 90 days. Empty hours mean intake anytime and fulfillment by arrangement. Existing definitions stay unchanged until edited or republished. Publication verifies the availability of a provider for each team queue, including nested child routes. New intake and loss of the last provider can move an unclaimed task to manager triage. An explicit zero allocation is a capacity planning value. Active provider membership governs queue access.
- Only a workspace designer can bind a portal topic to a team or approved human service. The service must be current, active, available without a team restriction, accept two text questions and contain only human tasks between start and finish. Bindings include the version. A superseding publication requires explicit re-selection. Additional public answers stay on the ticket. They do not become arbitrary workflow inputs. A linked follow-up starts in managed triage with a new history.
- Signed mailbox replies to provider updates require the original requester, message, current step, author and assignment revision. Clarification and resolution rules remain distinct. A closed, transferred or unrecognized message cannot create a new conversation by guessing the subject. Public mailbox challenges and the signed employee gateway have different identity models.
- A reminder makes an unanswered top-level request eligible for provider escalation to the manager. The manager decides whether to close it. An answer or withdrawn question supersedes the pending review. There is no automatic close interval. A designer can escalate a blocked top-level receipt or failed child launch to the same manager queue. The manager must review the family snapshot and assign follow-up for every completed or uncertain effect that supports reconciliation. Sending jobs block closure. The existing cancellation state stops open work and the outcome records why. Already-completed steps are preserved.
- Whole-request response and resolution targets use a policy snapshot at start. A service can copy another service's policy. Copies evolve independently. Step clocks can pause independently from service targets. The calendar supports one same-day weekday interval, holidays and supported time zones. First response is the earliest recorded provider message, clarification request, task completion or resolution. A report excludes withdrawn and rejected requests. The first-response measure is a proxy for useful work.
- Administrators can block downloads and protect attachment rows against deletion with separate controls. File review uses fingerprints and metadata. Active PDF markers trigger a precautionary quarantine on new uploads. Releasing a file requires an operator decision. External scanning, a complete retention policy and automatic deletion remain outstanding. The staged recovery report summarizes outstanding work before any decision to resume external deliveries.

## Consequences and checks

The staged archive remains disconnected from application and authentication roles. Its counts help an operator evaluate possible duplicate actions. The service and role defaults should be reviewed before applying organizational policy. No historical service, customer or workflow was reassigned as part of the migrations.

Use the [routing tests](../../test/service-routing.test.ts), [signed mailbox tests](../../test/email-intake.test.ts), [upgrade test](../../test/upgrade.test.ts), [archive test](../../test/workspace-archive.test.ts), [portal walkthrough](../../scripts/browser-portal.mjs) and [source walkthrough](../../scripts/browser-source.mjs). Record provider qualification, user acceptance and commercial approvals separately.
