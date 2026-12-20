# Experience architecture

## One system, four product experiences

The workflow graph is the **center of configuration and execution**, not a diagram all users must navigate. The requester sees an understandable outcome, the provider sees actionable work, the manager sees delivery and decision points, and the administrator can inspect and modify full definitions.

| Experience | Primary object | Home | Secondary navigation |
|---|---|---|---|
| Requester | Service / request | “What do you need?” | My requests, updates, help |
| Provider | Work item | My work, team queue | Conversations, related context, history |
| Manager | Team outcomes | Bottlenecks, approvals | Capacity, trends, exceptions |
| Administrator | Workflow / service | Workflows, services | Teams, policies, integrations, audit |

The pages that exist now are in [the new screens](../07-delivery/OPERATIONS-086.md).

## Information hierarchy

1. Current responsibility and next action.
2. Context and history relevant to that action.
3. Explanation of why the workflow took this path.
4. Broader process graph for authorized inspection.
5. Advanced configuration, logs and policies when explicitly requested.

## Common interaction requirements

- Consistent record identity across URL, search, notifications and event history.
- Fast keyboard actions; saved views; no hidden mandatory fields.
- Accessible, respectful status language; focus on outcome rather than ticket closure.
- Comments and requester-facing updates are clearly distinguished from internal notes.
- Permission-aware deep links for approvals, tasks, incidents and flow traces.
- Honest loading/error/empty states and reversible actions where practical.

## Cross-surface consistency

A single timeline must not contradict manager progress or agent task status. Model actual lifecycle separately from audience-specific labels; derive both from the same authoritative events.
