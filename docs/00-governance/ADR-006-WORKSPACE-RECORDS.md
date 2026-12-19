# ADR-006 · Workspace-defined records

**Status** Proposed governance policy, implemented for evaluation  
**Date** December 12, 2026  
**Owner** NounIQ engineering, with product owner review pending

## Context

FR-019 calls for customer-defined noun types and relationships. Equipment and locations already have stable workspace references, requester visibility and request-time display snapshots. Workspace records reuse those rules.

## Implementation

An administrator opts a workspace into custom records by publishing its first type. A type has up to sixteen labeled fields. Each field stores text, a calendar date, or a link to an equipment, location or workspace record. The schema declares the target category. PostgreSQL foreign keys keep links inside the workspace. A GIN index supports word search across text properties. Search and record details apply the record's current visibility. A related reference and its title appear only when the reader has access to that target.

Each publication creates an immutable schema version. Existing field keys, kinds and relation targets stay stable. New fields on a published type must be optional. Administrators can change labels and relax required fields. Updating an existing record explicitly applies the current version. Revision checks protect concurrent edits. The audit log records the acting member, record or type ID, revision and action. Submitted requests retain the reference and title seen at submission.

## Tradeoffs and review

Shared directory identities let search, intake, drafts and request history use one reference. A general-purpose entity editor or a full configuration management database would also require relationship lifecycle rules, discovery, ownership reconciliation and separate acceptance criteria. Per-field confidentiality, more granular schema-author roles and breaking migrations require an explicit policy before extending this model.

## Verification

The regression exercises concurrent schema publication, incompatible edits, private and cross-workspace records, hidden relationship targets, indexed property search, historical versions and the submitted snapshot. The browser walkthrough publishes a type, creates a record, finds it from the shared header and resumes a saved request. [Schema regression](../../test/noun-records.test.ts) · [Browser walkthrough](../../scripts/browser-test.mjs)
