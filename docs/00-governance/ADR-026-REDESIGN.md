# ADR-026 - One app made of plain sentences

**Status** Accepted for the screens and the plan. The rules under "Proposed defaults" are Proposed.  
**Date** 2026-12-19  
**Owner** Brandon Korous

## Context

The first build worked, but each role met a set of dashboards with words from the inside of the system. The owner asked for an app that is easier than the known service desks. The owner approved 58 boards and a nine-step plan. The boards are in [designs](../03-experience/designs). Sign in, permissions, audit and the workflow engine stay as they were. Old links must still work, and no tool may disappear.

## Considered options

- Change only colors and spacing. This is fast, but the words and the page structure were the real problem.
- Build a second app beside the first. Two apps show two truths and need two sets of checks.
- Rebuild each page on the same commands and the same parts. This was selected.

## Decision

Each role has one short menu. Each page answers one question and puts the next action first. All words are plain. SilicaUI supplies every control. Colors are registered SilicaUI colors, and sizes come from shared fluid values in `src/silica.css`.

### People who ask

- The separate review page of a request form is gone. The form shows "What happens after you send it" and links to the files in the draft. Old `review` links open the form.
- Requests that nobody sent have a search and a filter. The steps of a request and the end of an access request use plain words.
- The first page shows news that the person follows, and a thing that is broken now.

### People who do the work

- A worker can look up people, places and things. A worker sees directory records that are open to everybody, and only the jobs that are theirs. The server audits these reads.
- Guides are read-only for workers. The notes of the team are in the job, and the handoff read stays audited.
- The queue hides the subject of a job until a person takes it.
- The queue shows "Good for you" only when the workspace knows the free time of the person and the usual time of the job. Without these facts it makes no promise.

### Managers

- "What is stuck" lists only requests that cannot move until a person acts. It uses deadlines, owners, open questions and blocked systems.
- Requests that look the same appear together. The hint shows only the words that they share. A manager decides. A "no" is stored as an event.
- Team load, the time report and the ratings have their own pages. A rating row needs at least three different people. This is the rule of [ADR-024](ADR-024-REQUEST-EXPERIENCE.md).
- "People you need each day" is a preference of the device. It is not stored on the server.
- Old `section` links go through `viewOf` in `src/ui/workspace-route.ts`.

### Administrators

- A workflow is a list of sentences. There is no canvas, so there is no zoom and no map. "Find a step" replaces the map. Each action works with a pointer and with the keyboard. The page saves by itself, also when a person leaves.
- Each version shows who published it, the date and how many requests are open on it. Publishing checks for changes of other people.
- "Who changed what" has filters. The access list read is audited, and the "last here" time does not include the last read. Invite codes that wait come first.
- A person can take over a service without an owner with one command.
- A topic on the support page can be off. Migration 085 adds an index for activity, and migration 086 hides a topic that is off.
- `Workflows?q` opens the workflow editor. `History?q` and `History?trace` open "All requests".

### The outside

- The website, the support pages and the rule pages are always light. Sign in and the first steps follow the light or dark choice of the device.
- A customer sees the name of the company and never the names of staff. "It is solved" opens a normal request to stop, and a manager closes it.
- The first workflows are made together with the workspace. The same key never makes them twice.
- The addresses `/docs#start`, `#workflows`, `#intake`, `#queues`, `#assets`, `#operations`, `#portal`, `#domain` and `#tickets` still work. `/#questions` goes to `/docs`.
- The rule pages are promises. Their text is in `src/ui/rules.tsx` and their date is `rulesDate` in `src/company.ts`. Change the date when the words change.
- There is a real "not found" page, `/robots.txt`, `/sitemap.xml`, `/.well-known/security.txt` and `/api/status`. The status answer stays the same for ten seconds.
- The logo comes from `images/NounIQ-Logo-Pack`. Use color on light and ivory only on dark.

### Emails

The subject never contains what somebody wrote. The text uses plain words and a link to the request.

Connected systems read a timeline of events. Its summaries are a contract, so they keep the earlier words. People read other words for the same events. Both lists are in `src/request-progress.ts`.

### New reads and commands

All of them check the role, and all of them stay in one workspace. They are `nav-counts`, `stuck`, `open-work`, `look-alike`, `look-alike/dismiss`, `team-load`, `time-report`, `ratings`, `lookup`, `guides`, `intake/<id>/path`, `workflow-list`, `settings`, `admin-names`, `access-page` and `service-owner`.

### Proposed defaults

- Two requests look the same when they have the same workflow and share enough words. The limits are in `src/look-alike.ts`.
- A usual time needs at least three finished jobs. The limits are in `src/spare-time.ts`.
- A person without known hours has "too much" at six open jobs. The limit is in `src/team-load.ts`.

## Consequences

People who know the old app must learn new names. [The guide](../07-delivery/OPERATIONS-086.md) has a list of old and new names. Each page reads less data, but there are more small reads. The menu counts refresh by themselves.

There is no floor map, because the workspace has no map data. The price page shows no price, because no price is decided. The rule pages need a review by a lawyer before customers rely on them. A real mailbox and a person who handles requests to copy or delete data are also needed before that day.

Look at this decision again after the first tests with real people who do not know the app.

## Verification

`npm run test:acceptance` runs the unit tests, the browser checks of all four roles, accessibility scans in light and dark, the phone layouts and both restore rehearsals. The results are in the [verification log](../07-delivery/KERNEL-MILESTONE.md).
