# ADR-042: A request for another person

**Status:** Decided 2026-12-22. It adds to [ADR-039](ADR-039-PEOPLE-AND-INVITES.md).

## Context

Many people at a company never sign in. The front desk knows that the director of claims needs a laptop, but until now each request was for the person who sent it. People without an account got no news.

## Decision

- **Everybody with an account can ask for another person.** Under the box on **Ask** is the small link **Ask for somebody else**. The page of a person in **People** has **New request**. The search shows only names and job titles.
- **A request knows two people:** who asked (`started_by`) and who needs it (`requested_for`). Both can follow it, answer questions and say if it works, when they have an account.
- **The work follows the person who needs it.** Their manager says yes or no. A loan is in their name. Workers see their name, and who asked.
- **Nobody says yes to what they asked for or need.** If the manager asked, the approval waits until an administrator picks another manager.
- **A person without an account gets news by email**, if **People** has their address. The button opens `/request`, a page for that one request. There they can answer a question, say if it works, and stop the emails.
- **The link is the only proof.** Its key is after the `#`, so no server log has it. The database has only a digest. It works for 30 days, and stops when the person joins or is deleted. Opening the page changes nothing. Only a button does.
- **The page shows little:** the title of the request, who asked, the path and the open question. It shows no answers, messages or files, because an email can be forwarded.

## Consequences

Anybody who has the email can answer for the person, and the email says so. Messages from a worker go only to people with an account. A person with an open request or a loan cannot be deleted from **People**. A person joins with their proven address, and then keeps their requests and loans.
