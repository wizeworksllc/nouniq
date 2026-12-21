# ADR-030: Each support page has its own host on nouniq.support

**Status:** Accepted · 2026-12-20  
**Owner:** Brandon Korous

## Context

Each workspace can publish one support page for its customers. The page was at `nouniq.com/support/<name>`. The owner thought that this address could confuse customers. A page under the NounIQ website looks like a page of NounIQ, not of the company. A company could already connect its own checked address, but that needs a DNS change by the company.

## Considered options

1. `<name>.nouniq.support` on a new domain. The free Cloudflare certificate covers one level of name, so no paid certificate is necessary. Tenant pages do not share the name, the cookies or the reputation of `nouniq.com`.
2. `<name>.nouniq.com`. No purchase. Tenant pages share the platform domain, and names such as `www` and `app` need protection.
3. `<name>.support.nouniq.com`. Two levels of name. This needs a paid Cloudflare certificate, or a certificate from Caddy for each page. Caddy can only ask the Sparx endpoint whether a name is real, and that endpoint does not know NounIQ.

## Decision

Option 1. The owner chose `nouniq.support`.

- One DNS wildcard and one Caddy block serve all pages. A new page needs no DNS change and no release of the infrastructure.
- An address has one order: the company's checked address, then `<name>.nouniq.support`, then the old path. [portal-address.ts](../../src/portal-address.ts) holds this rule for the server, the worker and the browser.
- The server finds the page from the first label of the host. A host with more labels, `www` and the other kept names are not pages. A new page cannot take a kept name.
- The old path sends a 308 redirect to the page's own address. Old links in emails keep working.
- `NOUNIQ_SUPPORT_DOMAIN` turns the zone on. Without it, nothing changes.

## Consequences

- Cloudflare's edge holds the public certificate. Caddy shows Cloudflare a certificate from its own CA, so the zone must use the SSL mode **Full**. **Full (strict)** refuses that certificate. **Flexible** makes a redirect loop. A Cloudflare Origin CA certificate can replace it later. That needs the Cloudflare token to have the permission **SSL and Certificates: Edit**.
- Each page host has its own customer cookie. A customer who opens the old path and the new host signs in again once.
- The order of release matters. The DNS and Caddy must work before `NOUNIQ_SUPPORT_DOMAIN` is set in production. Otherwise the redirect sends customers to a name that does not exist.

## Verification

[portal-address.test.ts](../../test/portal-address.test.ts) checks the order of addresses, the redirect, the page on its own host, and the refusal of other hosts, deeper names, kept names and other pages.
