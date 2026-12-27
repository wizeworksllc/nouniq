# NounIQ on Sparx

The first release is `r084-01`. The primary origin is `https://nouniq.com`.
The same origin serves the website, `/signup`, `/login`, `/workspace` and
`/support`. Caddy redirects HTTPS www requests with a 308 and preserves
the URL path and query. No wildcard or additional support hostname is routed.
This database starts empty. Create an account and workspace through the
product. Delivery lab accounts and sample data stay in development.

## Release procedure

A merge to `main` releases NounIQ. See [release.yml](../.github/workflows/release.yml)
and [ADR-028](../docs/00-governance/ADR-028-AUTOMATED-RELEASE.md). It runs the
database tests, builds both images, migrates, rolls out and runs the four
checks below. If a check inside the cluster fails, it puts back the version
that ran before. Changes to `docs/` and to Markdown files in the root do not
release.

- **Release again, or go back one version:** open Actions, Release, Run
  workflow. Pick `release` or `rollback`. A second `rollback` goes forward again.
  A rollback runs the same checks as a release, except Chrome. A version that
  failed its checks leaves the history, so `rollback` never brings it back.
- **The first time:** release `terraform/bootstrap-azure/nouniq.tf` in
  wize-infrastructure. Then run the commands in its output `nouniq_github_setup`.
- **A release stops with AADSTS700213:** the name that GitHub sends is different
  from `nouniq_github_subject_prefix`. Read it again from GitHub.

## Release by hand

Use this only when GitHub cannot release. Never do both at the same time.

The [infrastructure change](https://github.com/wizeworksllc/wize-infrastructure/commit/f6fc7c820e7c2629ab2f05ad05f48b3da8be4cd0)
added the routes. The shared pipeline manages Caddy and the NounIQ Azure
resources. Check the active Azure subscription, the AKS context
`aks-sparx-prod-cus` and access to the registry, Key Vault and namespace.
Keep the deployment workstation and Terraform state restricted to operators.

Use PowerShell 7, Azure CLI, Docker Desktop in Linux mode, kubectl, Node 24,
the project dependencies and Chrome. Run from the application root after
acceptance tests. Choose a new unique tag for each build. Do not overwrite a
published tag or deploy two releases concurrently.

```powershell
$tag = 'r084-02' # example only
pwsh -NoProfile -File deploy/Build.ps1 -Tag $tag
if ($LASTEXITCODE) { throw 'Build failed' }
pwsh -NoProfile -File deploy/Release.ps1 -Tag $tag
if ($LASTEXITCODE) { throw 'Release failed' }
Get-Content -Raw deploy/check-db.mjs | kubectl --context aks-sparx-prod-cus exec -i -n nouniq deploy/nouniq-api -- node --input-type=module -
if ($LASTEXITCODE) { throw 'Database verification failed' }
Get-Content -Raw deploy/check-api.mjs | kubectl --context aks-sparx-prod-cus exec -i -n nouniq deploy/nouniq-api -- node --input-type=module -
if ($LASTEXITCODE) { throw 'API verification failed' }
node deploy/check-chrome.mjs
if ($LASTEXITCODE) { throw 'Chrome verification failed' }
node deploy/check-public.mjs
```

The build pushes separate runtime and migration targets. The deploy script
looks up immutable image digests. Secrets come from Key Vault through stdin.
The bootstrap Secret is removed after the Job. If interrupted, inspect the Job
before removing that release's bootstrap Secret. Neither Deployment can
read the owner's credentials. Re-run a failed migration with a fresh tag
only after inspecting the failure. Migrations must remain backward compatible
with the previous API and worker during rolling upgrades.

The database check uses TLS and rolls back both workspaces. The Chrome check
uses a loopback-only port forward and intercepts GET requests for the real
origin. It cannot demonstrate public certificate validity. For the public
check, set the apex A record to `20.12.217.0` and www CNAME to `nouniq.com`.
The Cloudflare proxy can stay enabled. Public DNS answers then show proxy
addresses. The public check verifies Cloudflare responses, the canonical
redirect and NounIQ content rather than expecting the origin IP in DNS.
Remove parking addresses. Preserve mail records. Wait for public resolution
and Caddy ACME issuance. Require a successful public check before announcing
availability. It checks both names, TLS, redirect, access control and probes. It also checks
`mcp.nouniq.com`, where AI agents connect ([ADR-038](../docs/00-governance/ADR-038-AGENTS.md)).
That route is in wize-infrastructure, and it must be live before this release.

## Operations and rollback

Inspect `kubectl --context aks-sparx-prod-cus -n nouniq get pods,jobs` and
the Deployment logs. Two API pods provide readiness against both database
roles. One worker polls across workspaces. Version 084 uses the existing
internal worker principal. Cloudflare terminates visitor TLS. Caddy uses HTTP-01 for both NounIQ
origin certificates. Keep the HTTP challenge path reachable from the edge.
If the default resolver still shows a parking site, compare its answers to
the active Cloudflare nameservers before changing the records.
Keep the network policy in place because Caddy
overwrites the client address that the app trusts.

For a bad upgrade, check schema compatibility and deployment history. Restore
the prior API and worker digests using `kubectl rollout undo` for the affected
Deployments and check both rollout statuses and all smoke checks. The first
release has no previous revision. For containment remove just the NounIQ
routes through the shared repository and scale down the two NounIQ
Deployments as needed. Preserve the namespace, secrets and database.
For data loss, pause writes, restore Azure PostgreSQL to a new private server
within the seven-day retention window, verify the roles and application
against the restored database in isolation, then switch connections and
restart both Deployments under a reviewed recovery plan. Runbook 19 has the
steps and the times from the rehearsal on 2026-12-21.

## Before the public pages go live

The privacy, terms, cookie, safety and data agreement pages make promises.
A merge to `main` is a release. Finish this list before the merge that shows
them on nouniq.com:

- A person reads legal@nouniq.com. The legal pages show it.
- Register a copyright agent at the United States Copyright Office and put the
  name, address, phone and email on `/terms#copyright`. Without it, the law
  does not protect us when a customer uploads the work of somebody else.
- A person reads support@nouniq.com, a Google group. The contact form sends
  there (`NOUNIQ_CONTACT_TO` in `runtime.yaml`). Each rule page sends people to
  that form, and `/.well-known/security.txt` names it. nouniq.com needs
  Google's MX records first, or the messages bounce.
- Put the Resend key in Key Vault as `nouniq-resend-apikey`, release, and send
  one test message. Without the key, NounIQ sends no mail and the contact form
  answers 503. See [ADR-032](../docs/00-governance/ADR-032-RESEND-MAIL.md).
- Somebody answers requests to copy or delete data in 30 days. The app has no
  button for this. Follow runbooks 16 and 17 in
  [operator runbooks](../docs/07-delivery/OPERATOR-RUNBOOKS.md). The tool for
  production is `deploy/Personal-Data.ps1`.
- Compare `src/ui/rules.tsx` with the servers: companies that get data, the
  region, the backup days, the cookies. Set `rulesDate` in `src/company.ts`
  to the day of the release.

## Current boundaries

- Interactive accounts use Better Auth email and password. No Entra setup.
- Mail goes out through Resend's HTTPS API from notifications@nouniq.com,
  only when the Key Vault secret `nouniq-resend-apikey` exists. No SMTP.
- Egress permits cluster DNS, the private database subnet, and HTTPS to
  Cloudflare's ranges for the API and worker (Cloudflare and Resend). External
  webhooks and provisioning require separately approved configuration.
  External receipts fail explicitly with no provider. No test receiver runs.
- The optional ClamAV socket is absent. File download scanning is inactive.
- The database has no standby. Azure offers none for this size (Burstable).
  A restore from the Azure backup took 8 minutes on 2026-12-21 (runbook 19).
- Alerts are in wize-infrastructure, in `terraform/envs/azure/nouniq-alerts.tf`.
  They go to support@nouniq.com. Runbook 18 says what to do.
- `/api/status` says `works` only when the site, the database and the worker are
  fine. The cluster starts the worker again when one of its queues hangs.
- The database, vault, registry and DNS records are in wize-infrastructure, in
  `terraform/envs/azure/nouniq.tf` and `terraform/modules/dns`. Its release
  applies them. Nobody applies them by hand.

## The console of WizeWorks

admin.wize.works calls the API on port 4312, through the Service `nouniq-operator`. The port opens only when
Key Vault has `nouniq-operator-token`. The same value is in `kv-wizeworks-prod-cus`, under the same name. To
change it, change both, release NounIQ, and then deploy the console. See
[the contract](../docs/05-integrations/OPERATOR-API.md).
