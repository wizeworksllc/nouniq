# NounIQ

NounIQ coordinates human and automated work. The localhost application uses Better Auth for accounts and PostgreSQL for sessions, tenant membership and durable workflow history.

## Run locally

From this directory with Docker Desktop in Linux-container mode, run:

```sh
docker compose up --build -d api
```

Open [NounIQ on localhost](http://localhost:4310) and sign in or create a local account. The API, database and workflow worker come up together. Existing accounts can use the same credentials.

Administrators land on **Home**. Choose **New Request** to request a service, report a need involving equipment or a facility, or describe a general request. When your workspace has accessible custom records, you can also choose **Workspace record**. **Assets** and **Places** let you start from a specific record. **Ctrl K** searches the pages, services and records you can access. Use the grid icon in the top bar to switch workspaces.

## Service operations

[Operations through migration 084](docs/07-delivery/OPERATIONS-084.md) covers requester and customer ratings, draft activity, first responses and follow-ups. See [ADR-024](docs/00-governance/ADR-024-REQUEST-EXPERIENCE.md).

[Operations through migration 081](docs/07-delivery/OPERATIONS-081.md) covers service incidents, maintenance, guides and suggested intake. See [ADR-023](docs/00-governance/ADR-023-SERVICE-UPDATES.md).

[Operations through migration 080](docs/07-delivery/OPERATIONS-080.md) covers cross-team limits, selective dispatch, recorded handling time, shift calculations and equipment due dates and renewals. See [ADR-022](docs/00-governance/ADR-022-SHARED-WORK-AND-CUSTODY.md).

[Operations through migration 078](docs/07-delivery/OPERATIONS-078.md) covers designated approval groups, staffing impact, demand forecasts, private planning scenarios and CSV export. See [ADR-021](docs/00-governance/ADR-021-APPROVAL-GROUPS-AND-FORECASTS.md).

[Operations through migration 076](docs/07-delivery/OPERATIONS-076.md) covers independent manager votes, regional calendars, rotating teams, capacity planning and scheduled backup capture. See [ADR-020](docs/00-governance/ADR-020-SERVICE-COVERAGE-AND-VOTING.md).

[Operations through migration 072](docs/07-delivery/OPERATIONS-072.md) covers credential expiration, shift coverage, conversation holds and managed workspace backups. See [ADR-019](docs/00-governance/ADR-019-STAFFING-AND-RETENTION.md).

[Operations through migration 069](docs/07-delivery/OPERATIONS-069.md) covers multi-branch recovery, skill requirements, reviewed retention cleanup and separate service calendars.

[Operations through migration 067](docs/07-delivery/OPERATIONS-067.md) covers split shifts, reply pauses, restricted intake, draft expiration, file removal, closure reasons and recovery checks.

Use the [operations guide](docs/07-delivery/OPERATIONS-062.md) to publish service questions, save portal drafts, distribute work by team capacity, inspect deadlines and replies, or retry a blocked receipt. See the [earlier walkthrough](docs/07-delivery/OPERATIONS-061.md) for service repair, field visibility, deadlines by priority, file screening and staged recovery.

- **Administration** shows service readiness, queue health and attachment controls. Choose a service to update hours, review dates or response and resolution targets.
- **Reports** shows target performance by service and policy revision. Expand a policy to see its calendar and recent misses. The period selects requests started during that UTC date range.
- **History** offers manager review for blocked workflows, including a blocked child step. Managers use withdrawal reviews to inspect affected work and assign any necessary verification before closing.
- Requesters and portal customers can create a linked follow-up from closed work. A provider can ask for a manager review after an unanswered reminder. An answer supersedes that review.

See the [routing and recovery decision record](docs/00-governance/ADR-014-ROUTING-AND-RECOVERY.md) for the exact public service restrictions, clock semantics and remaining limits.

## Website and customer support

The [website](http://localhost:4310/) links to [sign in](http://localhost:4310/login), [create an account](http://localhost:4310/signup) and [find a portal](http://localhost:4310/support). The interactive workflow example on the website runs in the browser and creates no work.

Explore [Product](http://localhost:4310/product), [Solutions](http://localhost:4310/solutions) and [Documentation](http://localhost:4310/docs) without an account. [Pricing](http://localhost:4310/pricing) carries team size and request volume into an editable [Contact](http://localhost:4310/contact) message. No rate is published. The development contact handler sends only to the fixed `inquiries@nouniq.test` inbox in Mailpit. Keep the confirmation reference when matching a submission to a captured message.

1. As a workspace administrator, open **Administration > Public support portal**. Choose an address carefully. The first save reserves it even while the portal is offline.
2. Choose a title, introduction and accent. Define up to eight topics. Each has a main prompt and up to twelve additional questions. Choose text, date or a single answer from a list. Mark fields required or optional and use an earlier answer to show a follow-up. Assign each topic to a provider, staffed team, manager triage or an eligible published human service. Re-select a published service after replacing its version. Enable the portal, save and copy the displayed link.
3. In a separate tab, open the link. Select a topic, enter a test email such as `customer@example.test` and use the latest eight-digit code in [Mailpit](http://localhost:4325). The code expires after ten minutes. This stack captures customer mail locally.
4. Save a draft to return later, or submit a subject and answer. Attach files at submission. Check **My tickets** for the reference and status. A customer can return using the same address. Select **Refresh** to see new replies.
5. Direct assignments appear in the provider's **My work**. A manager can assign unclaimed tickets from their operations queue. Use shared messages for customer updates, **Ask requester** for a required answer and **Request resolution confirmation** to verify a fix before completing the task.
6. Disable the portal and save to stop public intake and tracking. Staff retain the work history. See [ADR-012](docs/00-governance/ADR-012-SUPPORT-PORTALS.md) for identity, privacy and restore considerations.

### Portal content and branding

- Set the organization name and footer, choose an accent and upload a PNG or JPEG logo up to 256 KiB. Save to publish the new appearance.
- Add a category, title and content for each help article. Leave **Publish article** unchecked to keep a draft. Save and open the public address to test search, category filtering and shareable article links.
- Attach up to five files per ticket, including files added by staff. Each file must be a nonempty UTF-8 text file, PDF, PNG or JPEG no larger than 2 MiB. Customers can download attachments on their own closed tickets. Uploads stop at closure.
- To test a second address, choose **Use local preview domain**, save, then choose **Verify domain**. The address is `http://<slug>.localhost:4310/`. Clear the hostname and save to disconnect it. Disabling a portal takes both addresses offline.
- For an external hostname, save the name without a scheme, port or path. Add the generated TXT value at `_nouniq.<hostname>` and verify in Administration. Domain verification checks the record once. DNS routing and TLS termination must be arranged separately. This checkout binds to localhost and makes no external DNS changes. See [ADR-013](docs/00-governance/ADR-013-PUBLIC-CONTENT.md).

## First walkthrough

1. Choose **Create workspace**. The creator gets all four roles in this workspace so one person can test a handoff.
2. In **Workflows**, choose **Create workflow**. The editable equipment handoff starts with a provider task assigned to you. Try adding **Record a value** or moving a step using the keyboard buttons.
3. Choose **Validate**, **Save draft**, then **Publish**. Choose **New Request → Request a service** and submit the newly published service.
4. Open **My work** and complete the equipment task. Return to **Requests** to see the business outcome. Queues refresh automatically.
5. In **Workflows → History**, inspect the execution and its pinned version. Edit and publish a second version, or reuse a prior publication as a new draft.

For a multi-person test, use **People** to create single-use invitations for requester, provider or manager. Sign in with separate accounts in separate browser profiles and choose **I have an invitation**, or **Create or join workspace** if already a member. Give a provider the handoff and assign a manager an approval step. The manager sees pending decisions in **Reports**. Approval advances the workflow. Declining records the configured outcome and ends the run. The requester and approver must be different people. Additional role invitations can be redeemed by the same account.

## How work reaches a person

A published provider step can name an individual, route to a team, or wait for manager assignment. An individual assignment appears in that provider’s **My work**. An eligible team member opens **My work → Team queue** and claims the task. For a general equipment, facility or other request, a manager opens **Reports**, selects the unassigned request and chooses **Assign provider** or **Assign to team**. For team routing, add handoff instructions and choose **Send to team queue**. If the wrong team receives it, use **Change team**. A workflow with a fixed team keeps that team. The provider can open the request from their notification. The requester follows progress under **Requests**. They can search by request ID, title, service or outcome and filter open and closed requests. Opening a direct link locates the request on its history page.

Open the request in **My requests** or **My work** to exchange **Shared messages** while a provider is assigned. A replacement provider can read previous messages. Use **View handoff** for private staff notes. To require an answer or request sign-off, use **Ask requester** or **Request resolution confirmation**. A message alone does not satisfy either step.

Open the bell and choose **Unread only** to catch up. **Mark shown read** applies to the displayed batch of up to 50 notifications. Use **Ctrl K** to search your workspace. Providers can find their team's unclaimed work by team, service or request ID. Administrators can find a managed member by name and inspect an execution by pasting its ID.

In **People**, create a team and add a member who has the Provider role. A member can search **Team queue** by team, service or request reference. **Claim task** opens the request details. **View handoff** shows the internal instructions. **Release to team** returns the task to that queue.

In **My requests**, **Assigned tasks**, **Reports → Assignment queue** or **Execution history**, choose the filters you want, expand **Saved views**, name the view and select **Save current view**. Open the saved name later to reapply those filters. Names and search terms are private to your role and workspace.

Provider Home puts the team queue first. **My work** puts personal assignments first. Select **Due today**, **Overdue** or **Awaiting reply** to filter the full queue and **Assigned to me** to show it all again.

**Reports** opens the service report with outcomes and step performance. Search for a request by title or ID in the assignment queue. Each of the assignment, approval and system-wait lists has its own search and pages. Under **Duplicate requests**, a manager can link two reports while each requester continues to see their own progress.

To return issued equipment, open **Assets → Equipment issued to me**, choose **Submit return request**, then follow it in **Requests**. A manager assigns the receiving provider in **Reports**. The provider opens the task in **My work**, selects the item, and records the equipment return before completing the task.

In **Requests**, set **Request status** to **Waiting for me** to find both direct questions and open questions from related departments. Open the request and choose a department marked **Reply needed**. The assigned provider can send one reminder or withdraw an ordinary question. Required resolution confirmation stays in effect.

To cover an absence, open **Reports** and choose **Manage approval coverage**. Pick another manager, enter the start and end times in the displayed time zone and give a private reason. The covering manager receives pending and new approvals, except their own requests. Either manager can end coverage. Unfinished decisions return when coverage ends. A decision explanation is shared with the requester.

For an approval with a deadline, the builder defaults to **Notify managers and keep waiting**. Choose **Decline automatically** only if reaching the deadline must end the request. Set the requester outcome and try **Simulate missed deadline** before publishing.

For manual software fulfillment, open **My work** and choose **Access result**. Verify the actual grant before confirming access. When fulfillment is impossible, review the message and select **Close without granting access**. [How approval and access outcomes work](docs/07-delivery/INTEGRATIONS-AND-RECOVERY.md#approval-coverage-and-expiry)

## Try a service from intake to outcome

Open **Workflows**, select **Facilities repair** under **Starting point**, and choose **Create workflow**. Select **Request received** to edit the questions. Select the provider steps to confirm their assignees. Save and publish the draft. Each workspace can also start from Report an issue, Request software, Request equipment or Onboard employee.

Open **Requests** and request Facilities repair. Submit a location and description. In **My work**, open the assigned repair task and choose **Ask requester**. Return to **Requests → View question**, reply, and complete the task from **My work**. The requester can expand **View progress** to see the handoff and final outcome. For the software template, select a manager at design time and submit from a different account.

To make a service discoverable in everyday language, select **Request received** in the studio editor. Enter a short **Service description** and optional **Search phrases**, then save and publish. New templates come with editable examples. For example, publish the **Request equipment** template and type “I need a laptop” in **Requests → Find a service**. Matching services show their description and the phrase that helped identify them. Choose the service to proceed. **Show all services** clears the search. Published versions created before this feature are searchable by title.

A manager can move a waiting provider task to another eligible provider from **Reports → Reassign task**. Enter a reason for the studio audit history. **View service report** shows the workspace's open, completed and declined counts per service.

### Resume an unfinished request

Open a service with intake questions, enter an answer and optionally attach a file. Once **Draft saved** appears, refresh the tab. Your answers and files reopen together. **Save and close** returns to Requests, where **Unfinished requests → Resume** opens the same draft. Drafts belong to your signed-in account and workspace, so you can also resume from another browser.

Select **Review request** to check the saved answers, service version and attachments. Select a filename to download it or **Edit request** to make a correction. **Submit request** starts the workflow using the revision on screen and opens that request’s progress. Bookmark the page to return to the same request. If another tab edits the draft, **Reopen saved draft** loads that change for a fresh review. **Discard draft** in the editor removes the draft and its files.

The form keeps the version you opened. If the studio publishes a newer version, the form identifies both versions. Submission checks requester eligibility again. A conflicting edit from another tab offers **Reopen saved draft**. Files and partial answers are stored in the local PostgreSQL database. Drafts remain until submitted or discarded.

## Try attachments, email and a deadline

1. In the studio editor, select a provider task or an approval. Under **Deadline escalation**, choose **Around the clock** and set **Time allowed (minutes)** to **1**. Save and publish the version.
2. Request the service and attach a text file in the intake form. For a service without questions, use **Request with files**. The requester can also open **View progress → Attachments**. The current provider or approver can open **Attachments** on the assigned task.
3. Leave the task open for one minute. Open **Reports → Overdue tasks**. The manager can intervene while the task stays with its current assignee. Completing the task clears the outstanding escalation.
4. Open **Workflows → Email** for notification status and failed-delivery retry. Read the captured messages in the [local development inbox](http://localhost:4325). It is shared across local test workspaces. SMTP stays on the Docker network and the supplied configuration captures all messages locally. Each member can change **Email preferences** for their workspace.

The weekday clock counts Monday through Friday, 09:00–17:00 in the chosen time zone. Reassignment and clarification preserve the original due date. The development calendar covers weekdays and daylight-saving changes. Holiday schedules and pause policies require additional configuration work.

## Checks and storage

Use the [queue snapshot and troubleshooting guide](docs/07-delivery/OPERATOR-RUNBOOKS.md) to investigate stalled work, delayed email and failed deliveries.

### Try a recoverable delivery

In the studio editor add **Issue receipt**. Choose **Confirm receipt** for normal operation or **Recovery drill** to make the local receiver save a receipt and withhold three confirmations. Publish the workflow and request it. Complete any preceding human tasks. **Workflows → Deliveries** shows each delivery's attempt count, status and most recent problem. After the drill reaches **Needs attention**, enter a reason and choose **Retry delivery**. The receiver returns its original receipt, and the worker resumes the run. The execution history records attempts and the administrator's reason.

The receiver runs in its own Docker container with a private network and persistent receipt ledger. It receives an opaque delivery ID and the selected drill behavior. All application and workflow data remains in PostgreSQL. A receipt node targets this local service only.

```sh
docker compose -p nouniq-tests run --build --rm dev npm test
```

Use a separate Compose project for tests because the recovery suite briefly locks the audit table and disconnects a test worker. The build type-checks the application and tests and bundles React locally. The suite covers sign-in, salted password storage, role checks, workspace isolation, immutable versions, concurrent commands, and recovery.

For the complete acceptance run, use `npm run test:acceptance` after `npm ci` on a host with Docker Desktop, Node 24.16+ (24.x) and Google Chrome. The command uses the `nouniq-integration-check` Compose project on ports 4321 and 4326. It runs the database suite and TypeScript checks, signs in as each role, scans sidebar destinations in both themes, exercises account and integration paths, and restores an independent copy. The test project stays available for investigation. [Acceptance runner](scripts/acceptance.mjs)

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
