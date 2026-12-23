# ADR-040 - One standard for all pages

**Status** Accepted
**Date** 2026-12-22
**Owner** Brandon Korous

## Context

The pages of [ADR-026](ADR-026-REDESIGN.md) used many ways to do the same thing. Some tables had no search, filter or pages. Forms opened inside a list, beside a list or on a new page. Names such as "Who changed what" were friendly, but people did not know that they meant an audit log. The owner compared two versions of the page templates and chose version 2.

## Considered options

- Keep the first boards and repair each page alone. The pages would drift apart again.
- Version 1: big titles that are a sentence, and a full page for each action. It used much space for little information.
- Version 2: usual names, dense tables and one rule for what opens where. This was selected.

## Decision

[PAGE-STANDARDS.md](../03-experience/PAGE-STANDARDS.md) is the rule for every workspace page, with the [version 2 boards](../03-experience/designs/v2).

- An item opens as a full page, a side panel, a dialog, a menu or a message. The standards say when.
- Every table has search, filters and pages in the same place.
- Pages have the name that people know. This replaces the sentence titles of ADR-026.
- The Ask page and My work keep their layout. The owner saw no problem there.
- The People page shows everybody at the company, also people who never sign in.

## Consequences

Old addresses and old names in guides must still lead to the right page. Tests and guide videos that use an old name need a change. The first boards stay in the repository for pages without a version 2 board.
