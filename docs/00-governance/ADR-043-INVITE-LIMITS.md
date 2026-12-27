# ADR-043 - A small number of invites a day, and accounts that an operator can lock

**Status** Proposed
**Date** 2026-12-27
**Owner** Brandon Korous

## Context

On 2026-12-26 and 27, two new accounts used the invites of [ADR-039](ADR-039-PEOPLE-AND-INVITES.md) to send job scams to students. The name of the workspace was the scam, and that name is in the subject of the mail. NounIQ recorded 6,771 invites. The limit was 60 invites in 10 minutes for each person, with no limit for a day. The mail provider then stopped the mail key, so no mail went out for any customer.

## Decision

- One person, and one workspace, can send 25 invites in 24 hours while the workspace is younger than 7 days. After that it is 250. The database counts them, so a restart or a second server does not start the count again. All workspaces of a person count together. An invite that goes out again counts too.
- The name of a workspace cannot have an amount of money or a web address. An invite does not go out when the name of the workspace or of the sender has one.
- An operator can lock an account with `"lockedAt"` in `auth."user"`. A locked account cannot sign in, also not after a new password. To lock an account, set `"lockedAt"` and delete its rows in `auth.session`.

## Consequences

A big company that starts must write to support, use codes by hand, or wait for the next day. A name like "Booking.com" still works. A person can still make a new account with another email, but each one sends at most 25 invites a day. There is no screen for operators, and no alert when a workspace comes to the limit.
