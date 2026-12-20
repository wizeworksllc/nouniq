# ADR-027: The legal pages and what stands behind them

**Status:** Accepted. The owner confirmed the four business choices on 2026-12-20.  
**Date:** 2026-12-19  
**Owner:** Brandon Korous

## Context

The public release r084-01 takes accounts and has no privacy page and no terms. The redesign adds these pages. Each sentence on them is a promise, so the code and the operators must be able to keep it. The owner asked for a full legal review without an outside lawyer. This review is careful work with sources. It is not the advice of a licensed attorney, and it gives no protection of its own in a dispute.

## Decision

| Rule | What it asks | Where we answer it |
|---|---|---|
| [CalOPPA § 22575](https://california.public.law/codes/business_and_professions_code_section_22575) | What we collect, who gets it, how to ask for a change, how we tell people about changes, a date, and what we do with “do not track” | `/privacy`, also in the footer of each page |
| CCPA words for consumers | The kinds of data in the last 12 months, no sale, the rights | `/privacy#california`. The size limits of the CCPA probably leave us out as a “business”. The page keeps the promises anyway. |
| [CCPA service provider contract, 11 CCR 7051](https://www.law.cornell.edu/regulations/california/11-CCR-7051) | Exact reasons, no sale, no other use, no mixing, checks, stop and repair, help with rights | `/data-agreement` |
| GDPR articles 13 and 28 | Reasons, rights, helpers, written processor terms | `/privacy`, `/data-agreement`. We say that the product is for companies in the United States, and that European data needs an extra contract first. |
| [California breach law, Civil Code 1798.82](https://california.public.law/codes/civil_code_section_1798.82) | Tell people in 30 calendar days. Tell the owner of the data immediately. For more than 500 Californians, send a sample to the Attorney General in 15 calendar days. | `/privacy#wrong`, `/data-agreement#wrong`, runbook 17 |
| Online agreements in the Ninth Circuit ([Chabolla v. ClassPass, Godun v. JustAnswer](https://www.fenwick.com/insights/publications/ninth-circuit-reinforces-stricter-standards-for-online-user-agreements)) | Clear notice and a clear yes. A quiet line near a button can fail. | An empty checkbox at signup. The server refuses an account without it and keeps the version (`termsVersion`). |
| [Civil Code 1668, New England Country Foods v. VanLaw](https://www.clarkhill.com/news-events/news/california-supreme-court-holds-that-limitations-of-liability-provisions-are-unenforceable-for-willful-conduct-under-civil-code-section-1668/) | A limit on damages does not work for harm on purpose | The exceptions in `/terms#liability` |
| [DMCA, 17 U.S.C. 512](https://www.law.cornell.edu/uscode/text/17/512) | A way to report copied work, a rule for repeat offenders, and a registered agent | `/terms#copyright`. The agent is not registered yet. |

Four business choices, each with the usual answer for a small software company:

1. The most that we pay is what the customer paid to use NounIQ in 12 months, or 100 US dollars. The larger one counts. With a free product, a limit of zero can look unfair to a court. Money for other work of WizeWorks, like setup or custom software, does not count. The terms do not limit claims about that work, so each agreement for such work needs its own limit.
2. Disputes go to the courts in Tulare County or the Eastern District of California. There is no arbitration clause. Arbitration has a fee for the company in each case.
3. The product is for companies in the United States.
4. A company customer pays our cost when its own data or actions cause a claim against us.

## Other options

- Keep the line “With an account you agree” near the button. Cheaper, but courts in our circuit have refused such agreements.
- Ask each person with an earlier account again at sign in. Not built. Write to them, or ask them to make the account again.
- Buttons to copy and delete an account inside the app. Better for people, more work. The [operator tool](../../scripts/personal-data.ts) does it by hand today.

## Consequences

- `auth.user` gets the nullable column `termsVersion`. The normal Better Auth migration adds it. An earlier build ignores it.
- The API deletes ended sign-ins and codes each hour, with their internet addresses.
- When the words change, change `rulesDate` in `src/company.ts`. New accounts keep that date. Git keeps the words of each version.
- When mail is turned on, the mail company and the company of the mailbox get data. Add both to `/subprocessors` in the same release, and change “There are two”.

## Verification

[Rights and consent tests](../../test/personal-data.test.ts): no account without a yes, old sign-ins go away, one account can be copied and deleted, and one workspace can be deleted without a change to the next one.
