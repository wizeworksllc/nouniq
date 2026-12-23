# ADR-039 - Everybody is in People, and an invite goes out by email

**Status** Accepted
**Date** 2026-12-22
**Owner** Brandon Korous

## Context

An administrator could only make a code and send it in another way. People showed only the persons with an account. A director of claims or somebody at the front desk may never sign in, but they still have a job, a manager and a laptop.

## Considered options

- Only add an email to the page with the codes. People would still miss everybody without an account.
- Make an account for everybody. That would create accounts that nobody asked for.
- Keep a person and an account apart, and connect them when the person joins. This was selected.

## Decision

- `kernel.people` has everybody. A person without an account has an id that starts with `person:`. No sign-in can have such an id, and the database refuses other rows from the app.
- An administrator can add, change, import and delete people without an account. Only joining makes a person who can sign in.
- NounIQ sends the invite. The link has the code after the `#`, works one time, for 7 days, and only for the address that got it. The administrator never sees the code. The code in the inbox proves the address, so there is no second code.
- When a person joins with a proven address that is in the list, the two become one. The job, team, manager and things stay. Without the proof, nothing moves.
- A message in the invite can have 300 letters and no web address, so nobody can use NounIQ to send a link of their own.
- A code by hand stays, for an AI agent and for an installation without a mail server.

## Consequences

The home team of a person gives no work. Only the page Teams does that. The database and its backups now have the email, phone and job of people without an account, so a company needs a reason to keep them. The audit log has the id of a person, not the email or the phone. Requests for somebody else, and news by email to a person without an account, came with [ADR-042](ADR-042-REQUESTS-FOR-OTHERS.md).
