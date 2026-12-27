# ADR-044 - The staff of WizeWorks can stop spam from their console

**Status** Proposed
**Date** 2026-12-27
**Owner** Brandon Korous

## Context

On 2026-12-27, somebody had to write database commands to stop two spam accounts ([ADR-043](ADR-043-INVITE-LIMITS.md)). NounIQ had no screen for this. WizeWorks has one console for its products, admin.wize.works, and RocketEase is in it already.

## Decision

- NounIQ has a small API for that console. See [the contract](../05-integrations/OPERATOR-API.md).
- It has its own port, 4312. nouniq.com never serves it, a network rule lets only the console in, and each call needs a secret token. Without the token in Key Vault, the port is closed.
- An operator can lock and unlock an account, stop and allow the invites of a workspace, and give a workspace its own number of invites a day.
- An operator sees names, emails, dates, roles and numbers of invites. An operator never sees requests, files, messages or the addresses that got an invite, and cannot sign in as a customer.
- `staff.operator_log` keeps who did what, when and why. It has the id of an account, not the email.

## Consequences

The app role of the database can now read the title and size of every workspace, by functions made for this. The privacy page already says that we look at data to keep NounIQ safe. The administrators of a workspace do not see these actions in their own audit log.
