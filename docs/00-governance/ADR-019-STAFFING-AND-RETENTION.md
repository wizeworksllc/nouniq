# ADR-019 - Staffing and retention

**Status** Proposed  
**Date** 2026-12-18  
**Owner** NounIQ platform team

## Context

A team skill may require renewal. A qualified provider may be off shift. Request conversations and backup archives each carry information that can outlive the request. Operators need to preserve held material and keep enough copies for recovery.

## Considered options

- A single availability flag needs a manual change at every handoff. Weekly windows in a named time zone can cover overnight and split shifts.
- Reassigning work at shift end interrupts handoffs. Leaving expired qualifications in force lets someone complete work without its required skill.
- A time-based deletion job can remove the only recovery copy. Application access to archive storage also exposes private workspace contents to another process.

## Decision

Store schedules and skill dates on the provider's team membership. Check new assignments against the local shift and every required skill. Preserve work across a shift boundary. Block completion when a required skill lapses and let the worker return that task to the team. This updates the in-progress skill rule in [ADR-018](ADR-018-SERVICE-CONTROLS.md). Authentication and service clocks continue to operate independently.

Use an optional age since closure for shared messages, internal handoff notes and clarification exchanges. Bind the reviewed batch to the workspace, reviewer, policy version and eligible records. Preserve history, timing and decision fields. A conversation hold or a held file protects that request's conversation.

Give managed archives a separate inventory outside workspace snapshots. Require review for each expired copy and keep a minimum recent set. The operator owns the volume and verifies protected files before starting removal. A tenant lock serializes this with holds and policy changes. A durable retiring state allows the operator to finish after an interruption.

## Consequences

Existing teams initially have unrestricted hours and undated skills. Managers need to inspect coverage and maintain dates. Operators need a capture cadence, storage monitoring and time for archive checks under the tenant lock. Retention defaults to indefinite. Restoring older copies can bring back data that was removed later. Review the source and reconcile holds and removals before reopening access.

## Verification

Repeat [staffing and conversation tests](../../test/service-operations.test.ts), [archive checks](../../test/managed-backups.test.ts) and [browser acceptance](../../scripts/acceptance.mjs). See [operations](../07-delivery/OPERATIONS-072.md) for the walkthrough and limits.
