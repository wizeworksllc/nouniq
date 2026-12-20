# The words and pictures on the website

This page is for everybody who changes nouniq.com. The code is in `src/ui/site*.tsx`, `src/ui/site-guides.ts` and `src/ui/marketing.tsx`.

## Three rules

1. **Each sentence is true today.** Check the code before you write that NounIQ can do something. When a limit changes, change the number on the website in the same pull request.
2. **Say what is missing.** Each gap is written where a reader would look for it. `/fit` has the whole list.
3. **Show the app.** A picture on the website is a real screen with a made-up company. A part that you can try runs the same code as the app.

## Words

Write like a person who knows the work and explains it to a colleague. Use common words and normal American English. Short and long sentences can stand next to each other.

Do not use these. Readers know them from text that a machine wrote. The list comes from [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) on Wikipedia.

- Words that only sound big: seamless, robust, pivotal, crucial, landscape, tapestry, leverage, streamline, empower, elevate, unlock, showcase, foster, enhance.
- “Serves as”, “stands as” and “plays a role”. Write “is”.
- Pairs like “it’s not this, it’s that” and “not just this, but that”.
- A tail that praises the sentence, like “ensuring a smooth experience”.
- Three adjectives or three short facts in a row, only because three sounds nice.
- “Experts say” without a name.
- Long dashes, emoji, and a capital letter on each word of a heading.

`test/site-words.test.ts` finds most of them. It also stops an amount of money, because NounIQ has no price list and a rule cannot compare amounts.

## Layout

Do not use these: rows of three cards with an icon, small capital labels over headings, rows of big numbers, quotes or logos from customers that we do not have, gradients, or the same picture-and-text row again and again.

Each page gets one thing that only this page has: a search box, a vote, a workflow, a title to change. A limit goes into a table with the exact number.

A button has one to three words.

## Pictures

`scripts/site-pictures.mjs` makes each picture two times, for a wide screen and for a phone. It needs the test server on port 4321. `scripts/demo-company.mjs` fills the server with Kestrel Foods, a made-up company.

Take new pictures when a screen changes. Then look at each one before you commit it.

## A new page

1. Add the address, the title and the description to `sitePages` in `src/company.ts`. The server and the sitemap use that list.
2. Add the page to `productPages` or `teamPages` in `src/ui/site-parts.tsx`. The menu and the footer use those lists.
3. Add words for the search at the end of the page to `places` in `src/ui/foot.tsx`.
4. `scripts/browser-marketing.mjs` opens each page that the footer links to, at five widths.
