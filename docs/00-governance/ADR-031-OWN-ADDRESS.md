# ADR-031: A company can connect its own address to its support page

**Status:** Accepted · 2026-12-20  
**Owner:** Brandon Korous

## Context

A company wants its support page at its own address, such as `help.company.com`. Before this change, the settings page had one text box and a TXT record check. The check proved that the company owned the name. Nothing sent the name to NounIQ, and nothing made a certificate for it. In production, Caddy sent such a name to its last block, which belongs to Sparx. The page did not open.

The owner asked for two things. NounIQ must not force a company to use Cloudflare. If the company does use Cloudflare, NounIQ must do as much of the work as it can. Other DNS providers can follow later.

## Considered options

1. **Cloudflare for SaaS on our `nouniq.support` zone.** The company adds one CNAME record at any DNS provider. Cloudflare makes and renews the certificate. The first 100 names are free, then each name costs a small monthly fee.
2. **Caddy makes a certificate for each name.** No cost and no tie to Cloudflare. Caddy asks Sparx before it makes a certificate, so Sparx must also ask NounIQ. The two products then depend on each other.
3. **Keep only `<name>.nouniq.support`.** No own addresses.

## Decision

Option 1, with a guide for every company and "Do it for me" for companies on Cloudflare.

- **One record.** The company adds `CNAME <its name> → <random>.custom.nouniq.support`. Each address gets a new target. A record that another workspace left behind points to a different target, so it cannot connect a name to the wrong page. The CNAME proves the ownership, so there is no TXT record.
- **The edge contract.** [edge.ts](../../src/edge.ts) asks for three things: add a name, check it, remove it. Cloudflare is the first edge. A fake edge serves this computer and the tests. Each call is safe to repeat, because the name is the key. An error says if a later try can work.
- **The worker.** The table `kernel.portal_addresses` holds one address for each workspace and its state: `waiting`, `pending`, `active`, `stuck` or `removing`. The worker takes a lease of one minute, makes the DNS and edge calls outside a transaction, and then settles the answer and its audit event in one transaction. A dead worker leaves the address for the next worker. An address that is not live in 3 days becomes `stuck`. An admin can try again.
- **Live.** The settled `active` state writes the name to `support_portals.domain` with `verified=true`. The existing unique index decides between two workspaces. `kernel.portal_host` then finds the page from the name.
- **The guide.** The admin types the name. NounIQ reads the name servers and shows the DNS provider, a help link for it, the record with copy buttons and an email with the steps. A list shows each step. The page checks again on its own while a step is open.
- **Cloudflare "Do it for me".** NounIQ opens a Cloudflare page that makes a key with DNS: Edit and Zone: Read. The admin pastes the key once. NounIQ adds the CNAME as DNS only and then forgets the key. NounIQ does not store, log or audit the key.
- **The route.** wize-infrastructure sends every name that does not contain `nouniq.support` to Caddy port 8443. That port serves only NounIQ. Its certificate is fixed, because Cloudflare does not check the origin certificate in the SSL mode Full.
- **Closed until ready.** A release without `NOUNIQ_CLOUDFLARE_TOKEN` and `NOUNIQ_CLOUDFLARE_ZONE` hides the guide. The release reads them from the Key Vault secrets `nouniq-cloudflare-token` and `nouniq-cloudflare-zone` and writes the cluster secret `nouniq-edge`. An admin can still see and stop an address that works.
- **One way out.** The `nouniq` namespace blocks calls out by default. The network policy `cloudflare-api` in `deploy/base.yaml` lets the API and the worker reach Cloudflare's published ranges on port 443, and nothing else. Without it, both Cloudflare calls fail with "Cloudflare did not answer".

## Consequences

- An address checked with a TXT record before this change still shows and can be stopped. It cannot be started again in the old way.
- NounIQ needs a Cloudflare token with **SSL and Certificates: Edit** on `nouniq.support`. The infrastructure token needs the same permission and **Origin Rules: Edit**.
- The bare domain, such as `company.com`, cannot take a CNAME. The guide asks for a name under the domain.
- NounIQ does not yet email the admin when an address is live or stuck. The admin sees it on the settings page and in the audit list.
- A company that proxies its own CNAME through its own Cloudflare account hides the target. The guide tells the admin to use DNS only.

## Verification

[own-address.test.ts](../../test/own-address.test.ts) checks the name rules, the provider lookup, the Cloudflare calls and their replay, the "Do it for me" calls, the worker states, the lease, the 3 days, a retry, the removal, the audit events, the admin role and the second workspace.

**Update 2026-12-21.** The admins of the workspace get an email when the address is live or stuck. See migration `089-address-mail.sql` and the milestone.
