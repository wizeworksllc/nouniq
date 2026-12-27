# ADR-045 - A new workspace can invite 3 people until they join

**Status** Proposed
**Date** 2026-12-27
**Owner** Brandon Korous

## Context

[ADR-043](ADR-043-INVITE-LIMITS.md) lets a new workspace send 25 invites a day. A spam account can still send 25 on its first day, and 250 a day after a week. Almost nobody joins from spam, but the people of a real company do.

## Decision

- A new workspace can invite 3 people by email. Each person who joins with the link in the email gives 1 more.
- When 3 different people joined, only the limits of ADR-043 apply.
- A person who made more than one workspace has the 3 invites one time. If 3 people joined one of their workspaces, their next workspace starts without this rule.
- A canceled invite counts. An invite that we could not send does not count. Sending again to the same person is not a new invite, but the limit of a day counts it.
- When an operator gives a workspace its own limit ([ADR-044](ADR-044-OPERATOR-CONSOLE.md)), this rule does not apply to it.
- A code that the administrator sends by hand is not in this rule, because NounIQ sends no email for it.

The link goes only to the inbox, so a person who joins with it has that address.

## Consequences

A company that waits for its first people can send codes by hand, or write to support. A spammer can join with addresses of their own, and then the limit of a day still applies.
