# ADR-037: a code for a new account, and a list of allowed email addresses

**Status:** Accepted  
**Date:** 2026-12-21  
**Owner:** Brandon Korous

## Context

An invitation code lets in whoever has it. An administrator wants to say "only people with an email of our company", as in Jira, Freshservice and Zendesk. That is worth nothing if a person can type any address at sign-up. Until now, a person could.

## Considered options

**How a new account proves its address.** (A) A code before the account exists. (B) An account first, with a link to confirm it later, as Better Auth does by itself. With B, somebody can take an address that is not theirs and keep the owner out until they notice.

**Where the check happens.** (A) In the database function that redeems the code. (B) In the web host. With B, an older version of the app or a second path could go around it.

**Exact match or also below.** Does `@kestrel.example` let in `@mail.kestrel.example`? Some companies give names below their own to others, so "no" is the safe answer.

## Decision

**A code for a new account**

- A, with the same form as the code of [ADR-036](ADR-036-EMAIL-CHANGE.md): 8 numbers, 10 minutes, 5 tries, one use, and only for the browser that asked for it.
- Better Auth still makes the account and its password. A hook checks the code first. Nothing about the person is in the database before that, only the address and a sealed code.
- An address that has an account gives the same screen. Only its owner gets an email.
- Without a mail server there is no code. Then a developer can still make accounts, but nobody can turn a list on.

**The list**

- It is off at first. It has the part after the @, with exact match, at most 50 of them. When an administrator turns it on, their own address goes in first, unless everybody can get one like it.
- It decides who can join. It takes no access away. The page shows who does not fit.
- `gmail.com` and other public mail services give a warning. The administrator can add them anyway.
- An administrator can make a code for one other person. It works only for that whole address. NounIQ keeps the whole address only while the code waits. The history has only the part after the @.
- An account from before this change proves its address one time, when it joins a workspace that checks.
- A person who changes their email must fit the list of each of their workspaces. The way back to the old address always works.
- Customers on a support page are not part of this.

**Two database roles that stay apart.** The kernel does not know addresses, and the account side does not know workspaces. The web host gives the address of the session to the kernel. For the page of the administrator, it asks the account side only for the part after the @.

## Consequences

An administrator sees the part after the @ of the people in the workspace. The privacy and security pages say so.

A sign-up now needs working email. If the mail service is down, nobody can make an account until it is back. The screen says that the code did not go out.

The person with the code sees the list when their address does not fit. So somebody with a stolen code learns these names, but no person and no whole address.

The list of public mail services is in the code and is not complete. A new one gives no warning.

A former employee keeps the access until an administrator takes it away, also when the company closes the mailbox.

## Verification

See the [kernel milestone](../07-delivery/KERNEL-MILESTONE.md).
