# Visual workflow builder specification

## Experience goal

A process owner should be able to describe a process using understandable blocks, drag them on a canvas, connect them, configure them with clear language, test realistic branches, and safely publish.

## Layout

**Built, 2026-12-19.** The editor is one list of sentences, not a canvas. Each step opens in its place. "Find a step" replaces the map, and a step moves with the mouse or with its menu. [ADR-026](../00-governance/ADR-026-REDESIGN.md) records this choice. The canvas below was the earlier proposal.

**Left:** categorized block library and reusable templates. **Center:** pan/zoom graph canvas with alignment guides and minimap. **Right:** selected step configuration in human language. **Top:** workflow title/version, validation, simulate, publish, history. **Bottom/side drawer:** run traces and diagnostics when invoked.

## First-class nodes

- **Start/trigger:** portal submission, email, schedule, API, webhook, event, child workflow.
- **Human task:** assign to role/team/person; instructions; completion criteria.
- **Approval:** one/many approvers, delegation, rejection, timeout and escalation.
- **Condition:** expression using typed context and policy-backed predicates.
- **Action:** send message, update noun, execute integration, create record.
- **Wait/timer:** calendar-aware date or event wait, durable resume.
- **Parallel / join:** coordinate concurrent branches with explicit join policy.
- **Subworkflow:** reused versioned procedure with inputs/outputs and bounded recursion.
- **End/outcome:** successful, rejected, cancelled, failed, partially completed with reason.

## Never make users build plumbing

“Manager approval” and “Assign to IT” should be useful blocks, not six-node rituals. Provide templates for ordinary service patterns, with optional advanced expand/collapse.

## Validation and simulation

Check graph reachability, type correctness, dangling branches, missing owners, unbounded loops, invalid credentials, insecure data exposure, missing error paths and contradictory policy. Simulate roles, outcomes and failures with mocked side effects before publication. Report errors on nodes and provide accessible text list of results.

## Editing and publication

Draft autosave; explicit version history; compare/restore; separate draft vs published versions; optional reviewer approval; rollback means republishing a prior version, not rewriting already-running executions. Show impact estimate and required permissions. Protect concurrent editing with optimistic concurrency or explicit collaboration.

## Accessibility

Mouse drag-and-drop must have **keyboard and structured-list alternatives** for insert, reorder, connect and configure. Screen readers need node labels, connection descriptions, validation status and simulation results. Zoom, focus order and color contrast are required acceptance criteria.

## Usability target (hypothesis)

A nontechnical authorized user creates a common approval service from template in under ten minutes with minimal help. Measure against real participants.
