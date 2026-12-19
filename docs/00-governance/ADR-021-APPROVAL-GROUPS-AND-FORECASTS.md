# ADR-021 - Designated reviewers and workforce demand

**Status** Proposed  
**Date** 2026-12-18  
**Owner** NounIQ platform team

## Context

Some decisions require a specific set of managers. They can change jobs during an open vote. Team leads also need to know whether upcoming shifts can absorb likely work and what a change in demand would mean.

## Considered options

- Embed individual reviewers in every version, or pin a workspace group and resolve eligible members when the vote is assigned.
- Extrapolate completions, or count incoming tasks separately from available staff hours. Completed tasks alone understate demand when a team is short of staff.
- Compute one immutable estimate, or show a repeatable baseline alongside private, adjustable assumptions.

## Decision

A published approval can reference a tenant-scoped group. The publication fixes the group and voting rule. Live membership governs eligibility at routing, delegation, coverage, repair and voting. Keep valid votes cast before a change. Leave a decision visible for repair if no authorized reviewer is available. Retirement prevents new publication while existing references keep working.

Use the first team queue event and subsequent transfers into each team to estimate incoming work. Average comparable weekdays over complete dates. Apply planned hours, selected qualifications and explicit handling assumptions. Managers may save their own assumptions independently of filters. The projection has no dispatch, schedule, service agreement or notification side effects.

## Consequences

Group edits can affect waiting work immediately. Check pending counts and referenced workflows before saving. A requester who belongs to a group reduces the available pool. Importers must choose a destination group. Restore review compares group state and private saved views to detect changes since capture.

This model estimates load with fractional tasks and approximate shift hours. A shared provider can appear in several team or skill forecasts. Adding those forecasts can double count availability. The model does not infer effort from elapsed wall time or optimize roster assignments.

## Verification

See the [operator walkthrough](../07-delivery/OPERATIONS-078.md) and [milestone](../07-delivery/KERNEL-MILESTONE.md). The service, package and archive suites exercise tenant isolation, membership changes during voting, saved scenarios, coverage, transfers, expiry and restore drift. The voting and fallback browser scripts exercise the controls through actual sessions.
