# ADR-015 | Service controls and isolated recovery

**Proposed for owner review**  
December 18, 2026  
Engineering and operations

## Context

A service can lose its route, a failed child can follow a completed sibling and restricted records may predate a change to visibility. A restore can expose accounts that have lost access or repeat delivery attempts.

## Considered options

Editing historical records in place would lose the original schema and version. A client-side visibility flag would allow search to reveal restricted values. Closing one branch without reviewing the family could leave obligations unassigned. Activating an entire archive on import could repeat work.

## Implementation under review

- Apply current field restrictions to earlier record versions while keeping the original schema. Only administrators can read a restricted field. Restriction is one way until a disclosure review process exists. Do not put sensitive content into a shared record title.
- For missing catalog settings, preview a 90-day review date, intake at any time and fulfillment by arrangement. Prefer the existing team. Only use a current administrator who published the selected version as a fallback. The actor applying the repair receives no additional ownership.
- A priority change keeps the original service start time. The first response fixes the priority used for that measurement. Use current or final priority for resolution. The service policy and calendar stay pinned.
- Review failed child work at its root and recheck the exact blocked step on approval. Completed siblings retain their results. Reconcile external effects before treating the issue as resolved.
- Check downloads using a local scanner when configured. Require a clean verdict and check authorization again before sending bytes. No content is sent to a third-party service.
- A separately staged database can accept a restricted application connection after an explicit review and approval. The current identity namespace must match. Unsettled deliveries and active schedules block activation. This operation leaves the source and its application routing in place.

## Consequences

This design covers custom record properties and relationships. It cannot classify content copied by a user into free text. The download scanner depends on a local engine and updated signatures. Identity remapping, active migration across organizations, live provider behavior and formal service commitments need separate review. See the [implementation report](../07-delivery/OPERATIONS-061.md).
