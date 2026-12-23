# Page standards

**Status:** Accepted by the owner on 2026-12-22. See [ADR-040](../00-governance/ADR-040-PAGE-STANDARDS.md).

Every page of the workspace must follow this file and the [version 2 boards](designs/v2). When an older board or rule says something else, this file wins.

| Page | Board |
|---|---|
| Ask | [Ask](designs/v2/Ask.png). The page stays as it was. |
| People, and every other page with a table | [People](designs/v2/People.png) |
| Invite people, and every other side panel | [Invite people](designs/v2/InvitePeople.png) |
| One person, and every other page about one item | [Person](designs/v2/Person.png) |
| Delete, and every other dialog | [Delete a person](designs/v2/DeletePerson.png) |
| Audit log | [Audit log](designs/v2/AuditLog.png) |
| My work | The [first board](designs/Work.png). The page stays as it was. |

A page that already works well keeps its layout. Change it only where it breaks a rule below.

## Where an item opens

Ask these questions in this order. Stop at the first yes.

1. Must the person answer before they go on, and is there no undo? Use a **dialog**.
2. Does the person pick one thing from a short list? Use a **menu**.
3. Is it only news about something that is done? Use a **message**, with Undo when that is possible.
4. Does the person look at or change one item, with 6 fields or fewer, and still need the list? Use a **side panel**.
5. In all other cases, use a **full page**.

| Opens as | Examples | Limit |
|---|---|---|
| Full page | A list, a person, a request, the workflow editor | The default |
| Side panel | Invite people, edit a person, see a log entry | Up to 6 fields. One panel at a time |
| Dialog | Delete a person, throw away changes | One question, up to 2 fields. Never on top of a dialog |
| Menu | Row actions, sort order | No typing, except a search in a long list |
| Message | "Invite sent. Undo" | Never the only place for an error |

A drawer and a slide-in are the same thing. The name is **side panel**.

- A full page and a side panel have their own address. Back closes the panel, and a link opens it again.
- A side panel has no dark cover. The list stays in use. A dialog covers the page.
- On a phone a side panel fills the screen.
- Escape closes a panel, a dialog or a menu. The focus goes back to the control that opened it.
- A panel with unsaved changes asks before it closes.
- An item that can be undone needs no dialog.

## Tables

- Each table has search, filters and pages. Search and filters are above the rows. The count and the pages are below.
- The server does the search, the filter, the sort and the paging. The address keeps them.
- A new search or filter goes back to page 1.
- The page controls stay when there is only one page, so the table does not jump.
- No result: say so, and offer to clear the filters.
- A short list of facts, such as the details of one person, is not a table.

## Space

- Work pages are dense: a small title, one-line rows and no empty side.
- Pages to ask for something, phone pages and emails keep more room. People use them rarely.
- Buttons and fields stay at least 40 pixels high, and 44 on a touch screen.

## Names and buttons

Use the name that people know from other software. Do not make a sentence or a joke of it.

| Name now | New name |
|---|---|
| Who changed what | Audit log |
| Who can do what | Roles and access |
| What is stuck | Blocked requests |
| Where time goes | Reports |
| What people say | Feedback |
| Cover my decisions | Out of office |

- The page title is the name in the menu. A number next to it says how many.
- A button is a verb and a noun, in 1 to 3 words: "Invite people", "Export log". "Edit", "Cancel" and "Approve" can stand alone when the page makes the item clear.
- A page has one main button. Red is only for an action that deletes.

## Asking for something

Keep the page that exists. Do not add to it.

- One box: "What do you need?" It has no dropdowns and no other fields.
- While the person types, the box lists the workflows that fit the words.
- The last choice is always to send the words as written. A person reads them and finds the right team.
- A workflow asks its own questions after the person picks it.
