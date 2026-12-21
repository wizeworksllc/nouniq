# ADR-036: a person changes the email of an account

**Status:** Accepted. The list of allowed email domains is still proposed.  
**Date:** 2026-12-21  
**Owner:** Brandon Korous

## Context

The email address is the name for sign-in, and the way to get a new password. Until now, nobody could change it. The one who controls the address controls the account. So a change needs proof of the new address, and the old address needs a way back.

## Considered options

1. **`changeEmail` of Better Auth.** It asks for no password. Its link lives one hour and cannot be stopped. It does not sign out other devices, and it gives the old address no way back.
2. **The email code plugin of Better Auth.** It proves the new address with a code, but it has the same other gaps.
3. **Our own steps, on the Better Auth tables and with its password check.** More code for us to keep, but it closes the gaps.

**What administrators see.** (A) A line in the history. (B) Nothing. (C) An administrator says yes first.

## Decision

- Option 3, with A.
- To change: the password, then a code of 8 numbers to the new address. The code works for 10 minutes, for 5 tries, and only in the browser that asked for it.
- After the change, the other devices are signed out, and password links that wait are deleted.
- The old address gets an email with a link that works one time, for 7 days. The link signs out every device, closes the old password and asks for a new one. It also ends the links of later changes, so that a thief cannot take the account back.
- For those 7 days, nobody else can use the old address.
- An address that has an account gives the same screen. Only its owner gets an email.
- The history line has the domains (the part after the @), never the whole address.
- The database keeps no code and no link, only sealed values. The link is after a `#`, so no server log gets it.
- The email to the old address waits in the database, so a stop does not lose it.

## Consequences

Somebody who still reads the old mailbox can take the account back for 7 days. That can be a former employer. Without that way back, a thief with an open browser and the password would keep the account forever.

The limits on how often somebody can ask for a code count for each web pod. The limit of 5 tries is in the database.

The trigger on the account table belongs to the database owner. A staged copy of one workspace has no accounts, so it has no trigger.

## Proposed next: allowed email domains

An administrator writes a list for a workspace, such as `kestrel.example`. An empty list means "everybody", as today. Jira, Freshservice and Zendesk have such a list.

- **Join:** a person outside the list cannot use an invitation code.
- **Change:** a member cannot change to an address outside the list.
- **Members from before:** they stay, and the administrator sees who is outside the list.
- **Needed first:** a sign-up must prove its address with a code. Without that, anybody can type an address of the company.

One person can be in more than one workspace. The change must then fit the list of each one. The owner decides about this.

## Verification

See the [kernel milestone](../07-delivery/KERNEL-MILESTONE.md).
