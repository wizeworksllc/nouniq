# ADR-029: A website that shows the app

**Status:** Accepted · 2026-12-20

## Context

The owner asked for more complete marketing pages without the words and shapes that people know from AI text. The site had five thin pages. Some sentences were wrong: they showed a rule with an amount of money, and a workflow cannot compare amounts.

## Decision

- The website has 14 more pages: eight about parts of the product, four about kinds of teams, one that says who should wait, and one about moving. The old pages are fuller. There are 24 guides. The old addresses of the guides still work.
- The pictures are real screens of a made-up company. Two scripts make them. The server sends them from `src/pictures`, so the content policy stays at “only our own server”.
- The parts that people can try use the code of the app: the search, the count of votes, the path through a workflow, and the sentences of the steps.
- Each gap of the product is written on the page where people look for it.
- A test reads the text of the website and stops words from the [list](../06-brand/SITE-COPY.md).

## Consequences

A change of a limit or a screen now needs a change on the website too. The pictures add about 3 MB to the image. No price, customer, certificate or number of users may go on the site before it is true.
