# Customer adoption and migration

## Minimum safe migration path

Discover source system scope and export permissions; map teams, users, open requests, services, custom fields, approval policies, attachments and historical data. Decide what becomes active workflow vs read-only history and maintain correlation back to source.

## Transition approach

1. Import or configure identity, teams and service ownership.
2. Publish the first 3–5 services using guided templates.
3. Validate email routing and notification language.
4. Run old and new workflows in controlled parallel for selected use cases.
5. Verify records, statuses and permissions; create rollback plan.
6. Cut over only designated services, with staff and requester communication.
7. Review abandonment, cycle times and support questions weekly.

## Anti-patterns

Do not mass-import unclear custom fields into requester forms. Do not switch historical open tickets into active workflows without reconciliation. Do not promise a zero-effort ServiceNow replacement. Do not sync two masters bidirectionally without conflict rules.

## Enablement

Ten-minute administrator quickstart target (to be tested), role-based walkthroughs, template library, service owner checklist, escalation runbooks, import validation report and self-service help.

For a hands-on session, follow the [application walkthrough](../../README.md#first-walkthrough) and [assignment guide](../../README.md#how-work-reaches-a-person). The [operating guide](INTEGRATIONS-AND-RECOVERY.md) covers identity mappings, mail review, stuck deliveries, equipment returns and workspace transfer. An operator can [stage one workspace](INTEGRATIONS-AND-RECOVERY.md#transferring-one-workspace-to-a-restricted-staging-database) before reconciling identity ownership, open work and external effects for cutover.
