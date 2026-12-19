# ADR-012 - Customer support portals

**Proposed for engineering and privacy review**  
December 17, 2026

## Context

An organization wants to receive tickets from customers, confirm who is replying, and route work through the same provider and manager surfaces as internal requests. A customer must be able to return after signing out. The public address must reveal only details the organization published.

## Considered options

Workspace invitations would let a customer browse internal surfaces. Tracking links that confer access can be forwarded and copied. A separate passwordless Better Auth session lets the customer use a verified mailbox without a workspace membership. It adds a separate identity store to back up and a dependency on email delivery.

## Proposed decision

Reserve an address when a designer first saves portal settings. Keep the address reserved while disabled. Publish a positive list of fields through an exact address lookup. Require the current revision for edits and ticket submission. Keep the internal catalog, provider routing and staff identities private.

The host creates a tenant-specific login alias from the workspace identifier and a digest of the normalized email. The separate Better Auth instance stores the verified delivery address in its private name field at registration. That field contains personal data. Do not treat the alias as anonymization. Verification codes expire in ten minutes and are stored hashed. The one-hour, path-scoped session is checked against the tenant on every customer command. A customer's mailbox is the unit of access. People sharing that mailbox can see each other's tickets for the organization.

The kernel gives a customer a distinct requester identifier with no workspace roles. It checks portal status inside the transaction and joins the portal ticket to its tenant, run and requester. The managed general request workflow pins version 1. Submission saves the topic, settings revision and provider choice with the run. A missing provider routes work to manager triage. The worker rechecks provider membership. Existing shared messages, assignment revisions, questions, resolution decisions and audit events carry the conversation. The portal projects only customer-visible data.

A notification worker can resolve a verified address for an enabled portal while holding a matching active lease. Mail includes the public portal address, event description and short reference. Ticket text stays in the portal. Notification retry uses the existing outbox and stable message ID. Verification mail is synchronous and a customer can request another code. Both use Mailpit in this development stack.

## Consequences and verification

Run `npm run test:acceptance` with the isolated Compose stack. The portal checks cover duplicate submissions, a second customer, a second tenant with the same email, concurrent portal sessions, resolution feedback, membership separation, disabling and mail delivery. The workspace archive test checks that settings and customer run bindings survive staging. A workspace-only archive excludes authentication data. Returning customers need the matching identity store when restoring service.

Before external operation, settle retention and erasure rules for contacts, captured mail and ticket content. Address reassignment, mailbox ownership changes, shared mailboxes, custom domains and multi-instance abuse controls need a separate operational review. Current rate counters are in the API process. Do not expose Mailpit or the development stack to public networks.
