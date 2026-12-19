# ADR-011 · Shared updates during provider work

**Proposed for engineering and privacy review**  
December 12, 2026

## Context

A requester needs to add details after submission and a provider needs to communicate progress. The existing question asks for a reply, can suspend the service clock and can be used for resolution confirmation. Handoff notes may include sensitive instructions for a provider.

## Considered options

- Adding a visibility switch to private notes creates a risk of disclosing operational information.
- Reusing questions makes routine updates look like a required action.
- A separate conversation can follow the same workflow and audit history while keeping its audience explicit.

## Decision

Use a shared conversation on a single workflow run. The requester and the active assigned provider can read the conversation and send messages during provider work. The requester keeps read access after closure. A replacement provider can read earlier messages while assigned. Managers acting only as managers, former providers and unassigned team members have no access. Separate child workflows have separate conversations. Withdrawal reconciliations retain their dedicated evidence path.

The application stores the step and assignment revision with each message. Posting locks the task and checks the current assignee and revision. A change of assignment requires the sender to review the draft. An unchanged retry uses the same submission ID. The database commits the message, audit reference and notification together. The audit event and notification exclude the message text. The in-app bell counts unread items visible to the signed-in member across their current roles in the selected workspace. Bulk acknowledgement applies only to the listed IDs.

## Consequences and review

Shared updates never answer a required question, change a service clock, confirm resolution or close a task. Sensitive material belongs in the designated private channels. A message is limited to 1,000 characters. The UI loads ten at a time, newest page first. Unsent drafts live in the open form and do not survive navigation or refresh. A customer retention policy and legal hold procedure remain open. Revisit the audience before enabling broader collaboration or external delivery of message content.

## Verification

The Edge scenario changes the assignment twice while the requester composes an update, then discards the successful response to the first submission. The next attempt must leave exactly one message. Restore checks read the conversation in the recovered application and replay its original ID.

[Authorization and replay tests](../../test/request-updates.test.ts) · [Browser checks](../../scripts/browser-test.mjs) · [Migration](../../db/052-request-updates.sql)
