# ADR-033: One template for every NounIQ email

**Status:** Accepted · 2026-12-21  
**Owner:** Brandon Korous

## Context

The first real emails from production were plain text with a bare link. The owner compared four layouts, each based on a well-made email from reallygoodemails.com, on the "NounIQ email designs" canvas. The owner picked design D, "cards and numbers", after Mercury's digest. The owner also asked that the logo row show the type of email and the team that sends it, and that every email offer more help.

## Decision

- One layout for every email: `src/email.ts`. A sender fills a `Letter` with words and links. The words of each email are in `src/letters.ts`.
- The HTML part comes from the SilicaUI email engine (`@wizeworks/silicaui-builder/email`, `toEmailHtml`). The fixed rows (the logo row, the facts, the help list) are inline-styled tables in `html` nodes, because email apps need tables.
- Every email has a plain text part made from the same `Letter`.
- Top row: the NounIQ logo, the team or company under it, and a round icon for the type of email on the right.
- Then a headline, one short line, a white card with the facts, one button, and "More help".
- More help sends people to the right owner first. A person in a workspace gets their own company's Help (or Guides), then NounIQ guides and the status page. A customer of a support page gets that company's page, then how NounIQ keeps data safe and the status page. No customer email links to NounIQ sales pages.
- Every workspace notice ends with "Choose your emails".
- The pictures are PNG files in `images/mail`, served at `/mail/<name>.png`. Email apps do not show SVG. `scripts/mail-icons.ps1` draws them.
- `scripts/email-preview.ts <folder>` writes every email as a file to look at.

## Consequences

- Words that people type (a question, a request name, a company name, a contact message) are escaped. Only http, https and mailto links go into an email.
- The support code stays in one piece, so copy and paste works.
- Outlook on Windows shows square corners. Gmail and Outlook do not load Inter; they use the system font.
- An email app that blocks pictures shows the logo's alt text and no icons. The words still say everything.
- A new kind of email needs a function in `src/letters.ts`, and nothing else.
