# NounIQ

NounIQ coordinates human and automated work. The localhost application uses Better Auth for accounts and PostgreSQL for sessions, tenant membership and durable workflow history.

## Run locally

From this directory with Docker Desktop in Linux-container mode, run:

```sh
docker compose up --build -d api
```

Open [NounIQ on localhost](http://localhost:4310) and sign in or create a local account. The API, database and workflow worker come up together. Existing accounts can use the same credentials.

Say what you need on the first page. Press **Ctrl K** to find a page, a request, a person or a thing. A person with more than one role changes the job at the top of the menu: **Ask for things**, **Do the work**, **Lead the team** or **Set up NounIQ**. [The guide to the new screens](docs/07-delivery/OPERATIONS-086.md) has a list of old and new names.

## Service operations

[The new screens](docs/07-delivery/OPERATIONS-086.md) covers the redesign and migrations 085 and 086. See [ADR-026](docs/00-governance/ADR-026-REDESIGN.md). The guides below are older. They describe the same tools, but with the earlier page names.

[Operations through migration 084](docs/07-delivery/OPERATIONS-084.md) covers requester and customer ratings, draft activity, first responses and follow-ups. See [ADR-024](docs/00-governance/ADR-024-REQUEST-EXPERIENCE.md).

[Operations through migration 081](docs/07-delivery/OPERATIONS-081.md) covers service incidents, maintenance, guides and suggested intake. See [ADR-023](docs/00-governance/ADR-023-SERVICE-UPDATES.md).

[Operations through migration 080](docs/07-delivery/OPERATIONS-080.md) covers cross-team limits, selective dispatch, recorded handling time, shift calculations and equipment due dates and renewals. See [ADR-022](docs/00-governance/ADR-022-SHARED-WORK-AND-CUSTODY.md).

[Operations through migration 078](docs/07-delivery/OPERATIONS-078.md) covers designated approval groups, staffing impact, demand forecasts, private planning scenarios and CSV export. See [ADR-021](docs/00-governance/ADR-021-APPROVAL-GROUPS-AND-FORECASTS.md).

[Operations through migration 076](docs/07-delivery/OPERATIONS-076.md) covers independent manager votes, regional calendars, rotating teams, capacity planning and scheduled backup capture. See [ADR-020](docs/00-governance/ADR-020-SERVICE-COVERAGE-AND-VOTING.md).

[Operations through migration 072](docs/07-delivery/OPERATIONS-072.md) covers credential expiration, shift coverage, conversation holds and managed workspace backups. See [ADR-019](docs/00-governance/ADR-019-STAFFING-AND-RETENTION.md).

[Operations through migration 069](docs/07-delivery/OPERATIONS-069.md) covers multi-branch recovery, skill requirements, reviewed retention cleanup and separate service calendars.

[Operations through migration 067](docs/07-delivery/OPERATIONS-067.md) covers split shifts, reply pauses, restricted intake, draft expiration, file removal, closure reasons and recovery checks.

Use the [operations guide](docs/07-delivery/OPERATIONS-062.md) to publish service questions, save portal drafts, distribute work by team capacity, inspect deadlines and replies, or retry a blocked receipt. See the [earlier walkthrough](docs/07-delivery/OPERATIONS-061.md) for service repair, field visibility, deadlines by priority, file screening and staged recovery.

- **Settings** lists what needs you first. **Hours and promises** has the hours, the review day and the time limits of each service. **What works now** shows the queues.
- **Reports** shows how long people waited, and for what. **More numbers** has the results for each service and each promise.
- A blocked workflow shows in **Blocked requests** for a manager, and in **Settings > All requests** for an administrator.
- A manager can ask for checks after a request stopped. A person who asked can open a new request from a closed one.

See the [routing and recovery decision record](docs/00-governance/ADR-014-ROUTING-AND-RECOVERY.md) for the exact public service restrictions, clock semantics and remaining limits.

## Website and customer support

The [website](http://localhost:4310/) links to [sign in](http://localhost:4310/login), [a new account](http://localhost:4310/signup) and [find a support page](http://localhost:4310/support). Everybody can read [Product](http://localhost:4310/product), [Your team](http://localhost:4310/solutions), [Guides](http://localhost:4310/docs) and the rule pages in the footer. [Price](http://localhost:4310/pricing) shows no price. It takes the size of the team to an editable [message](http://localhost:4310/contact). On this computer the message goes only to the test address `inquiries@nouniq.test` in Mailpit.

1. Open **Settings > Support page for customers**. Pick the short name carefully. The first save keeps it for you, also when the page is off.
2. Write a title and the words under it, and pick a color. Add up to eight topics. Each topic has a main question and up to twelve more questions. Pick who gets it: a person, a team, a manager first, or a live workflow. A topic can be off. Turn the page on and save.
3. Open the link in a different browser window. Pick a topic, use a test address such as `customer@example.test` and read the code in [Mailpit](http://localhost:4325). The code works for ten minutes.
4. Send the request, or leave it and come back later. A customer can come back with the same address.
5. A worker finds the request in **My work** or in **Team queue**. They can write to the customer, ask a question or ask if it works.
6. Turn the page off to stop new requests. The history stays. See [ADR-012](docs/00-governance/ADR-012-SUPPORT-PORTALS.md) for identity and privacy.

### Portal content and branding

- Set the company name, the logo and the words at the end of the page. The logo is a PNG or JPEG up to 256 KiB.
- Write guides for customers. A guide that is not on the page stays a draft.
- Attach up to five files per ticket, including files added by staff. Each file must be a nonempty UTF-8 text file, PDF, PNG or JPEG no larger than 2 MiB. Customers can download attachments on their own closed tickets. Uploads stop at closure.
- To test a second address, choose **Use a test address on this computer**, save, then choose **Check it now**. The address is `http://<slug>.localhost:4310/`. Clear the hostname and save to disconnect it. Disabling a portal takes both addresses offline.
- To give each page its own host, start the stack with `NOUNIQ_SUPPORT_DOMAIN=support.localhost`. A page is then at `http://<slug>.support.localhost:4310/`, and `/support/<slug>` sends people there. Production uses `nouniq.support`. See [ADR-030](docs/00-governance/ADR-030-SUPPORT-ZONE.md).
- A company can connect its own address on the settings page. On this computer, a fake edge makes the lock at once, and **Use a test address** fills in `<slug>.localhost`. Production needs `NOUNIQ_CLOUDFLARE_TOKEN` and `NOUNIQ_CLOUDFLARE_ZONE`. See [ADR-031](docs/00-governance/ADR-031-OWN-ADDRESS.md).
- For an external hostname, save the name without a scheme, port or path. Add the generated TXT value at `_nouniq.<hostname>` and choose **Check it now**. Domain verification checks the record once. DNS routing and TLS termination must be arranged separately. This checkout binds to localhost and makes no external DNS changes. See [ADR-013](docs/00-governance/ADR-013-PUBLIC-CONTENT.md).

## First walkthrough

1. Make an account. Choose **Make or join a workspace**, write a name and pick some things that people can ask for. These workflows are live at once. You get all four roles, so one person can test everything.
2. On **Ask**, say what you need, such as "I need a laptop". Pick the match, answer the questions and select **Send request**.
3. Change to **Do the work**. Open the job in **My work**, do it and select **Mark it done**.
4. Go back to **Ask for things** and open **Your requests**. You see each step and the result.
5. Change to **Set up NounIQ** and open **Workflows**. Open a workflow, change a sentence and select **Publish**. The old requests keep the old version.

To test with more people, open **People** and select **Invite people**. NounIQ sends an email with a link. **Get a code** makes a code that you send yourself. Each link and each code works once. With email on, a new account also needs the code from its inbox. The mail catcher shows it on this computer. Use a separate browser profile for each account. A person with an account types the code under **Make or join a workspace**. The person who asks and the person who says yes must be different people.

## How work reaches a person

A step can go to one person, to a team, or to a manager who picks somebody. A job for one person shows in **My work**. A job for a team shows in **Team queue**, and a member selects **Take it**. The subject of the job shows after that. **Good for you** shows jobs that fit the free time of the person, if the workspace knows it.

A manager opens **All open work** to find a request, give a job to somebody else or change the team. **Blocked requests** shows only requests that wait for a person. A workflow with a fixed team keeps that team.

In a job, **Messages and notes** has two parts. A message goes to the person who asked. A note is only for the team. **Ask and wait** sends a question, and the job waits for the answer. A message alone does not answer a question.

**What is new** shows the news. Select **I have seen these** to clear it. The choice of emails is on the same page.

To give equipment back, open **Your things**, pick the thing and select the button to give it back. A worker checks it and writes down that it is back.

When you are away, open **Out of office** and pick another manager and the days. That person decides for you, but never about their own requests. The decisions that are open come back to you after the last day.

A step that waits for a yes can have a time limit. When nobody answers in time, NounIQ tells the managers and waits. It can also stop the request, if you pick that in the workflow.

If a worker cannot give access, they pick the reason in the job. The person who asked reads that reason. [How approval and access outcomes work](docs/07-delivery/INTEGRATIONS-AND-RECOVERY.md#approval-coverage-and-expiry)

## Make something new that people can ask for

Open **Workflows** and select **Make a new one**. Start with an example. Read it from top to bottom, and change the sentences. Open the first step to change the questions, the description and the words that people use to find it. Open a step to pick who does it. **Try it** walks through the steps and sends nothing. **Publish** opens a page that shows what changes.

### A request that is not finished

The form saves your answers and files by itself. Close the page and come back later. **Your requests** has a list of requests that you did not send. The draft belongs to your account, so you can also continue in a different browser.

The form shows what happens after you send it. If the form is new, the page says so. If you changed the draft in a different window, select **Open the saved draft**. **Throw it away** removes the draft and its files.

## Try files, email and a time limit

1. Open a workflow and give a step a time of one minute, for day and night. Publish it.
2. Ask for it and add a text file. The person who has the job can open the file.
3. Wait for one minute. A manager sees that it is late in **All open work**. The job stays with the same person. When the job is done, the warning goes away.
4. Open **Settings > Email** to see each email and to send one again. Read the emails in the [local mailbox](http://localhost:4325). On this computer no email leaves the machine.

The clock can run all the time or only in working hours. Giving a job to somebody else does not change the time limit.

## Checks and storage

Use the [queue snapshot and troubleshooting guide](docs/07-delivery/OPERATOR-RUNBOOKS.md) to investigate stalled work, delayed email and failed deliveries.

### Try a recoverable delivery

Open a workflow and add **Wait for a receipt**. Open the step and pick the practice with a problem. The local receiver then keeps the receipt and hides three answers. Publish the workflow and ask for it. **Settings > Connected systems** shows each receipt. After three tries the receipt says that it did not come. Write a reason and try again. The receiver gives the first receipt back, and the request goes on. Who did this and why is in the history.

The receiver runs in its own Docker container with a private network and persistent receipt ledger. It receives an opaque delivery ID and the selected drill behavior. All application and workflow data remains in PostgreSQL. A receipt node targets this local service only.

```sh
docker compose -p nouniq-tests run --build --rm dev npm test
```

Use a separate Compose project for tests because the recovery suite briefly locks the audit table and disconnects a test worker. The build type-checks the application and tests and bundles React locally. The suite covers sign-in, salted password storage, role checks, workspace isolation, immutable versions, concurrent commands, and recovery.

For the complete acceptance run, use `npm run test:acceptance` after `npm ci` on a host with Docker Desktop, Node 24.16+ (24.x) and Google Chrome. The command uses the `nouniq-integration-check` Compose project on ports 4321 and 4326. It runs the database suite and TypeScript checks, signs in as each role, scans every page of the menus in both themes, exercises account and integration paths, and restores an independent copy. The test project stays available for investigation. [Acceptance runner](scripts/acceptance.mjs)

For the four-user browser walkthrough, use PowerShell with Node 24.16+ (24.x), npm and Google Chrome installed:

```powershell
npm ci
$env:NOUNIQ_PORT = '4321'
$env:NOUNIQ_MAIL_PORT = '4326'
docker compose -p nouniq-browser up --build -d api
npm run test:browser
docker compose -p nouniq-browser stop
Remove-Item Env:NOUNIQ_PORT, Env:NOUNIQ_MAIL_PORT
```

The browser runner creates synthetic accounts in that local test project. It exercises the visual editor, publication, approvals, the provider handoff, execution history and version restoration. It checks a phone viewport and runs automated accessibility scans. Human keyboard and screen-reader testing are still valuable. The original CLI fixture demo remains available with `docker compose run --build --rm dev npm run demo`.

The API is published only on the loopback interface. PostgreSQL accepts local socket connections from mapped container users. The API has separate database roles for account data and tenant-scoped kernel commands. The fixture/migration runner has elevated permissions. Better Auth stores salted password hashes. Its session-signing key is generated locally and retained in a restricted Docker volume. Start-up applies auth schema migrations on new and existing kernel volumes. Use `docker compose stop` to stop the application and retain accounts and workflows.

## Engineering entry points

- [Engineering conventions](AGENTS.md) and [product documentation](docs/README.md).
- [Local auth decision and boundaries](docs/00-governance/ADR-002-LOCAL-AUTH.md) and [authentication tests](test/auth.test.ts).
- [Kernel architecture](docs/00-governance/ADR-001-WORKFLOW-KERNEL.md) and [milestone evidence](docs/07-delivery/KERNEL-MILESTONE.md).
- [Local platform test scope and limitations](docs/07-delivery/LOCAL-PLATFORM.md).
- [Graph validation](src/definition.ts), [transactional commands](src/kernel.ts), [worker](src/worker.ts) and [database migration](db/001-kernel.sql).

## Sparx release

Use the [Sparx AKS release guide](deploy/README.md) for the product deployment, operator checks, DNS, service limits and recovery. The Compose examples in this document remain separate from the deployed database.
