# Workspace design

Every page must follow the [page standards](docs/03-experience/PAGE-STANDARDS.md) and the [version 2 boards](docs/03-experience/designs/v2). They say where an item opens, what each table has, how to use space and which names to use. A page without a version 2 board follows the 58 first [boards](docs/03-experience/designs). [ADR-026](docs/00-governance/ADR-026-REDESIGN.md) and [ADR-040](docs/00-governance/ADR-040-PAGE-STANDARDS.md) record the choices. Put the board and the page side by side before you call a page done.

## What each page must do

- Answer one question, and put the next action first.
- Use small words and short sentences. Say "ask", "job" and "give back". Do not show words from the inside of the system, such as "run" or "execution".
- Say what is true. Show a number only when the workspace knows it. An empty page says what to do next.
- Keep every tool for a keyboard, and keep the same actions on a phone in reading order.

## Color and shape

Four shapes stand for four kinds of things. A person is a slate arch. A place is a teal leaf. A thing is an ochre leaf. A process is an aubergine rounded square. Put a shape on a button or a row as its picture. Do not make a button or a container from a shape.

Use flat fills. Do not use gradients, glows, labels in capital letters or invented numbers. The font is Inter. The logos are in `images/NounIQ-Logo-Pack`. Use the color logo on light and the ivory logo on dark. Do not stretch or change it.

The [website words and pictures](docs/06-brand/SITE-COPY.md) have their own rules. The website, support pages and rule pages are always light. The workspace, sign in and the first steps follow the light or dark choice.

## SilicaUI first

Use the SilicaUI React parts for each control, form, alert, table and menu. Use the same SilicaUI classes on the account page, which is plain HTML. `test/silica-ui.test.ts` stops raw controls in the React pages.

- Pick a color with the `color` and `variant` of the part. Do not paint over a part with a background or border class. If a color is missing, register it in `src/silica.css`. Each SilicaUI part then knows it.
- Take sizes from the shared values in `src/silica.css`. They grow and shrink with the screen. Do not write fixed sizes in a page.
- Use the shared pieces in `src/ui/parts.tsx`: `Heading`, `Sheet`, `Rows`, `RowItem`, `Shape`, `Face`, `Tag` and `Strip`. Add a piece there only when two pages need it.

## Page frame

`src/ui/frame.tsx` has the one menu for each role. People who only ask see a bar at the top. The other jobs have a side menu. A phone has a bar at the bottom, and "More" opens the rest. A person with more than one role changes the job in the menu.

Old addresses keep their meaning. `src/ui/workspace-route.ts` sends each one to the new page. Add a line there when a page moves.

## Workflow editor

A workflow is a list of sentences. Each step has its place in the list, its own box and a menu that can move or delete it. The mouse can drag a step, and the menu does the same. The page saves by itself.

## Lists with two views

`Collection` offers a table or cards. Only "More numbers", "What people say" and the lists of places and services use it. The choice is kept in the browser for each account, workspace, role and page. Both views must have the same data, permissions and controls.
