# ADR-024 - Request experience and unfinished work

**Status** Proposed  
**Date** 2026-12-18  
**Owner** NounIQ platform team

## Context

Completing work or confirming a resolution tells us little about how easy the process was. A saved draft can represent work in progress, a deliberate pause or a failed attempt to get help. Operational reports need useful denominators while personal drafts remain private.

## Considered options

- Reuse the resolution confirmation as a rating. This would mix a workflow decision with an opinion.
- Collect survey text and expose individual responses. That would invite sensitive disclosures, require review controls and create additional retention obligations.
- Offer optional satisfaction and ease scores on closed requests. Use separate measures for observed actions and pending work.

## Decision

A requester may save, revise or remove two scores on their own closed root request. A verified portal customer must also have access to the published portal and own the ticket. A row lock and expected revision protect concurrent edits. Removal clears the scores in the live database and retains the revision. Audit events contain a revision reference. The workflow and its closure stay intact.

Manager reports group by workspace service or portal topic and UTC opening period. Scores require at least three distinct respondents within each displayed row. Count each rated request once. Count each original once for linked follow-ups and once for rework regardless of repetitions. Time to first human response uses the first recorded main-request provider message, question, task completion or manager decision. Automated resolution does not stop that clock. SLA calculations remain independent.

Count committed draft creations, explicit discards and submissions per day and channel. Separate fixed database aggregates return current inventory and seven-day inactivity after verifying the active workspace manager. Keep requester-only row policies. Exclude expired portal drafts. Eligible activity starts at migration 083. No historical activity is inferred from current inventory.

## Consequences

A three-respondent threshold is a proposed display rule. It cannot guarantee anonymity, especially when filters overlap. Request ratings are linked to a request in storage. Backups follow existing retention settings. Scores and activity totals have no automatic purge policy. Neither an idle draft nor a follow-up proves that the original service failed.

## Verification

Test both channels, ownership, stale edits, replay, removal, date boundaries, repeated follow-ups, staff access, archived workspaces and CSV suppression. The Chrome walkthrough covers edit and removal, channel and period filters, table and card layouts, queue navigation and the saved-draft count for a different requester.
