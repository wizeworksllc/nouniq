# Service operations through migration 067

See the [design decisions](../00-governance/ADR-017-SERVICE-OPERATIONS.md) and [previous guide](OPERATIONS-062.md). New settings are optional. Use disposable requests in a test workspace for destructive actions.

## Set hours and pause rules

1. Edit service settings and set first response and resolution targets. Choose a working calendar and its time zone. Set the first weekday shift. Under **Split shifts and exceptions**, add later shifts in chronological order. For example, set 08:00 to 12:00 and add 13:00 to 17:00.
2. Under **Hours for**, select a weekday to replace that day's schedule. A specific date replaces the entire schedule for that date. Add Saturday hours or mark a particular Saturday closed. Remove an override to return to regular hours. A holiday cannot also have a date override. Use up to four non-overlapping same-day shifts per day.
3. Enable **Pause resolution while waiting for the requester** if the service agreement allows it. Save and start a new request. Ask the requester a question before the resolution deadline. Under **Reports > Service targets**, expand the relevant policy. The deadline shows **Paused for reply**. Reply and refresh to see the revised deadline. Overdue items stay overdue. First response still counts the provider's question.
4. The clock uses direct questions on the main request, including resolution confirmations. Ending a wait resumes the remaining working time. Waiting on a child workflow, an approval or a team assignment does not pause the main request. The policy at intake remains in force for that request.
5. Workflow task and approval deadlines use the same calendar editor. Configure a provider's step pause separately. Publish a new version for future runs. Existing versions retain their original hours.

## Limit access to answers

In the workflow builder or public portal editor, add a text, choice or date question. Check **Limit this answer to the requester and assigned providers**. Publish, submit as a requester and compare the unassigned manager queue with the assigned provider task. The manager and approver should see the ordinary fields only. Reassign the task and check access from the old and new provider accounts.

Restricted answers cannot supply routing, dependent questions or automatic approval rules. Do not map one into an unrestricted child question. Place sensitive information in an explicitly restricted field. Titles, free-text descriptions, shared messages and attachments have their own visibility. This does not change older answers or encrypt fields in the database and backups. Do not use these questions to collect credentials.

## Manage private drafts

Open **Public support portal** and choose **Saved draft lifetime**. The default has no expiration. Choose 7, 30, 90, 180 or 365 days. A save uses the current policy and shows the expiration to the verified customer. Existing drafts keep their original date until saved again. Once expired, a draft cannot be resumed or submitted. The worker removes expired drafts in batches even with the portal disabled and records the count in the workspace history. This applies to customer portal drafts only.

## Remove a closed request's file

An administrator opens **Attachment controls** and looks up the full request ID. Check the file fingerprint against the reviewed file. A closed request without a hold on that file offers **Permanently remove attachment**. Select a reason and confirm the fingerprint before removing it. Refresh after a conflicting revision. Respect the hold owner's process before releasing any hold.

This action deletes the live attachment and filename. The previous download link stops working. Other files remain available under their usual rules. A repeat submission cannot recreate the attachment. The system keeps audit metadata and digests. Existing downloads and backup copies remain subject to separate retention controls.

## Review closure outcomes and recovery

Filter request history for failed fulfillment, closed without reply or false alarms. A linked decision identifies the root request and the failed branch. Other branches stopped by the decision appear as related work. Reports separate those outcomes from ordinary withdrawals. The underlying stopped execution still uses `cancelled`. Historical records without a linked decision retain a generic label.

Follow the [recovery procedure](INTEGRATIONS-AND-RECOVERY.md#review-and-activate-an-isolated-workspace) for a staged copy. Changes to compared file, draft, visibility or work records block isolated activation. Inspect the flags, resolve differences on the source and prepare a new export. No identities or traffic are switched.

## Still open

- Retention for other record types, free-text redaction, backup lifecycle and separate controls for sensitive exports.
- Multiple calendars within one service agreement, overnight shifts, and staffing based on skills and availability.
- Recovery for more automated step types, provider-specific compensation and cross-organization identity reconciliation.
- Sustained load, physical devices and manual assistive technology testing. Live third-party verification is deferred.

See the [milestone](KERNEL-MILESTONE.md) for test results.
