# ADR-013 - Public content, forms and support hostnames

**Proposed for engineering, privacy and operations review**  
December 17, 2026

## Context

Each organization needs its own content, public questions, attachments and branded entry point. Product inquiries must reach the platform operator independently of any tenant. Public visitors should be able to read help articles before providing an email address.

## Options considered

An independent CMS could manage drafts, publishing and domains with a separate permission model. A portal-specific form engine would duplicate the workflow question validator. Arbitrary redirects for custom domains could break the boundary between a customer session and a workspace account.

## Proposed decision

Store bounded content alongside the portal settings under the same revision check. Administrators edit the full record. Exact public lookup returns only published articles, approved appearance fields and customer questions. Article bodies are plain text. Article links use a stable identifier. Images are served separately with a declared image type. Workspace membership, routing and the verification challenge stay private.

Use the workflow question renderer and validator with customer-safe types. Omit directory records and employee prefills. Store validated labels and answers with the ticket, separate from the managed workflow graph. An earlier answer can control visibility. Changing answers during a submission retry is a conflict. The assigned provider and authorized triage view can read the snapshot after later form edits. Files use the workflow attachment store, per-run quotas, assignment checks and download audit. The portal also requires the ticket binding and verified customer. Content signature checks are not malware scanning.

An administrator reserves a new external hostname by proving control of a DNS TXT record. Generate a new challenge whenever the name changes. Read DNS outside the database transaction and recheck the administrator, revision, hostname and challenge under the update. A partial unique index prevents duplicate active claims. The only shortcut is the exact slug under .localhost for development. The active hostname serves the corresponding portal, its public assets and the matching support API. Workspace and platform authentication use the platform host. Customer cookies stay on the host used for verification. Signing in again on another address shows the same tenant history.

Marketing is shared. The contact form sends to a fixed local capture address with a submission reference. The visitor's address is used for reply information only. No tenant gets a copy. Pricing remains undecided under P-007.

## Consequences and checks

Use `npm run test:acceptance` with Docker Desktop. Edge tests cover public pages, contact mail, conditional fields, published and draft visibility, host isolation, file authorization, provider work and customer replies. Restricted-role tests supply a controlled TXT resolver for successful and conflicting claims.

External DNS routing, certificates, periodic revalidation, malicious file detection, content moderation, mailbox retention and a staffed external inquiry channel require operating decisions before public rollout. The current handler uses the configured platform scheme and port for portal aliases. No domain or certificate provider credentials are required for the local walkthrough.
