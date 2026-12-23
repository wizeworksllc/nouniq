# ADR-041 - One sidebar for all roles

**Status** Accepted
**Date** 2026-12-22
**Owner** Brandon Korous

## Context

The side menu of [ADR-026](ADR-026-REDESIGN.md) showed the pages of one role at a time. An owner has every role, and had to switch the job in the menu under the name to see the other pages. Settings was in the middle of the list. Workflows had no place beside People, Places and Things.

## Considered options

- Keep the switch and only move Settings down. The owner still sees only a part of the pages.
- One list for each role, with folds. Each fold is one more click, and it hides where a page is.
- One list with all pages that the person can open, in groups. This was selected.

## Decision

- The sidebar has the pages of every role of the person, one time each, in this order: **Work**, **Directory**, **Manage**, **Review**. **Settings** stays at the bottom, above the name.
- **Directory** has People, Places, Things and Processes. A **process** is what people can ask for. A **workflow** is the list of steps inside it, so the editor and its papers keep that word.
- Only work pages have a number. A number means that something waits.
- News is the bell beside the logo. **Out of office** is in the menu under the name. **On loan** is a tab of Things for a manager.
- A person who only asks keeps the bar at the top. A person who also works there gets **Back to work**.
- On a phone the first two pages are in the bar at the bottom, and **More** has the rest.
- The menu only shows and hides pages. The server still checks the role for each page and each action.

## Consequences

The addresses did not change, so old links work. `view=Workflows` opens Processes. All pages of an owner fit on a screen of 900 pixels. On a smaller one the list scrolls and a shadow shows that there is more, but Settings and the name stay in place. Guide videos that show the old menu need a new recording.
