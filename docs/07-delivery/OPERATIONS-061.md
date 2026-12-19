# NounIQ operations through migration 061

December 18, 2026

[Previous review](SERVICE-OPERATIONS-060.md) | [Proposed service policies](../00-governance/ADR-015-SERVICE-CONTROLS.md) | [Test strategy](QUALITY-STRATEGY.md) | [Verification log](KERNEL-MILESTONE.md)

## Administrator walkthrough

1. Open **Administration > Service readiness**. When a published service is missing information, use **Preview missing defaults** to check the exact set of changes. Applying a stale preview fails. When possible the repair uses the original publisher, preserves any owner team, fills missing hours with intake at any time and fulfillment by arrangement, and schedules missing reviews for 90 days out. A complete record can still need a staffing or due-date review. Follow [queue recovery](OPERATOR-RUNBOOKS.md) for those issues.
2. In **Service availability**, select a service. Set its work calendar and first response and resolution targets. Customize low, high or urgent priority if needed. New requests retain the selected targets and calendar. Changing priority preserves the original start and the priority used for a response already sent. Open **Reports > Service targets** to see the policy and priorities for recent misses.
3. Under **Manage record types**, check **Administrators only** on confidential fields before publishing. Try a text field and a relationship. Administrators can inspect the values and their reads are audited. Requester access omits the labels, values and links. Requester search excludes the protected properties. The restriction also covers records using an older schema. Do not put sensitive material in shared reference or title fields.
4. Under **Attachment controls**, open a request from **Quarantine and retention holds**. Check the metadata, then apply a hold and a separate download restriction. Releasing a download preserves the hold. This does not retract earlier downloads. The [scanner instructions](INTEGRATIONS-AND-RECOVERY.md#file-screening) describe the optional local download check.
5. In **History**, choose **Review failed work** on a blocked child workflow. Describe what needs review without exposing private diagnostics. A manager can review the failed node and all affected work from **Reports > Withdrawal reviews**. Closing the request requires assignments for every completed or uncertain effect eligible for reconciliation. A retry invalidates the old snapshot. The parent and unfinished siblings close together. Completed sibling outcomes stay in history.

## Operator checks

- [Directory readiness](INTEGRATIONS-AND-RECOVERY.md#directory-readiness) checks local configuration, authorization of groups, active manual fallback providers and requester mapping coverage without contacting a provider. [Service readiness](../../src/service-routing.ts) checks pinned descendants, inactive assignees, paused directory dispatch and queues with zero allocated capacity. Staffing still governs eligibility. An allocation is a planning input.
- [Workspace activation](INTEGRATIONS-AND-RECOVERY.md#review-and-activate-an-isolated-workspace) compares the staged membership roster with the current source, verifies Better Auth identities and checks pending work before granting application access to one isolated database. A stage must have a matching digest and preview. It never changes traffic routing. Use an isolated environment for rehearsal.
- The alternative operator path for catalog repair is `node scripts/catalog-defaults.ts WORKSPACE_UUID preview` in the worker container. Review the service list before using `node scripts/catalog-defaults.ts WORKSPACE_UUID apply TOKEN`. Rerun preview to verify the result. Each changed service receives an audit event.

## Delivery lab

All 18 active catalog entries have an accountable owner, review date and hours. Six changes were recorded. New employee onboarding retained its date and hours. Front desk check-in outage retained its owner team. Record a delivery receipt, Facilities repair, Repair deadline drill and Request equipment received all three missing fields. Five review dates were set to March 18, 2027. No workflow version or historical target was rewritten. The lab retained 277 executions, including 31 waiting with their original versions.

## Boundaries and next work

| Area | Remaining work |
|---|---|
| Routing and intake | Capacity-aware assignment, richer approved portal mappings beyond two text inputs and broader conversational handoffs. The directory preflight cannot establish that a credential works. |
| Recovery | A distinct failed state, branch-specific repair without closing the family, and provider-approved compensation for reversible actions. A manager still decides when to close unanswered work. |
| Privacy and files | A policy for sensitive request answers, free text, search, logs and exports beyond custom records. Complete retention and disposal. The scanner adapter has protocol tests. A deployed engine and signature management remain separate. |
| Targets | Multiple shifts and exceptions, abandonment measures, service-wide pauses and deeper navigable reports. The first-response event is a proxy for an effective response. |
| Transfer and operations | Verified identity remapping to a new organization, source-specific historical imports, reconciliation of pending actions, cutover, sustained load and alert delivery. Isolated activation changes a database permission only. |
| External validation | Live email, Entra and monitoring qualification, physical devices, assistive technology and user observations. The automated browser coverage varies by engine. |

## Evidence in the checkout

- [Recovery and priority tests](../../test/service-routing.test.ts), [custom field restrictions](../../test/noun-records.test.ts), [scanner protocol](../../test/scan-download.test.ts) and [archive activation](../../test/workspace-archive.test.ts)
- [Browser acceptance runner](../../scripts/acceptance.mjs), [public and staff walkthrough](../../scripts/browser-portal.mjs), [staffing and closure](../../scripts/browser-fallback.mjs) and [four-role workspace checks](../../scripts/browser-test.mjs)
