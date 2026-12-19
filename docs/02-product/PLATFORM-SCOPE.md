# Platform scope and acceptance criteria

The delivery target is the full NounIQ workflow orchestration platform. The requirements span the [PRD](PRD.md), experience, platform and integration specifications. The capabilities and checks below guide implementation across milestones. Track verified behavior and outstanding work against those requirements until completion.

## Cross-role capabilities

- Multi-tenant organization and team administration; user invite / SSO strategy chosen before pilot.
- Requester portal with catalog, simple adaptive entry, attachments, updates and timeline.
- Service definitions; workflow graph editor with validation and drafts.
- Execution support for start, condition, task, approval, notify, delay, end and webhook/action (when safely configured).
- Agent queue; manager approval/workload views; admin service management.
- Email channel with safe threading and sender verification.
- In-app/email notifications, audit history, search, operational controls, basic status summaries.
- Five starter workflows, including failure and rejection branches.

## Capabilities requiring separate product decisions

These topics were identified during planning. Confirm their requirements and priority with the owner before treating them as commitments or exclusions.

- Fully generalized visual expression language.
- AI-generated workflow configuration.
- Hundreds of native integrations.
- CMDB discovery, IT asset lifecycle and mature change advisory boards.
- Sophisticated custom reporting builder.
- Marketplace, complex billing, dedicated on-prem deployments.

## Cross-role acceptance criteria

1. Each exemplar runs from start to a truthful final outcome with tested exception paths.
2. A business admin can change, test and publish a service with no hidden developer operations.
3. Requester/agent/manager/admin sessions pass accessibility checks.
4. Permission, audit, replay, recovery, migration and backup drills pass defined tests.
5. Documentation, support runbooks, and pilot onboarding exist.
6. Known constraints and risks are visible to pilot organizations.
