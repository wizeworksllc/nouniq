# ADR-032: NounIQ sends its mail through Resend

**Status:** Accepted · 2026-12-20  
**Owner:** Brandon Korous

## Context

Production had no mail. Password reset, support page codes, notices and the contact form were all off. The owner added `nouniq.com` to the company's Resend account and verified it there.

The production network lets the API and the worker reach Cloudflare's ranges on port 443 (ADR-031), and nothing else outside the cluster. `api.resend.com` is behind Cloudflare. `smtp.resend.com` is an AWS load balancer whose addresses change, so a network rule cannot name it.

## Decision

- All mail goes to `https://api.resend.com/emails` when `NOUNIQ_RESEND_KEY` is set. SMTP stays for local work and tests.
- The sender is `NounIQ <notifications@nouniq.com>` (`NOUNIQ_MAIL_FROM`).
- The release reads the Key Vault secret `nouniq-resend-apikey` and writes the cluster secret `nouniq-mail`. Without it, NounIQ sends no mail.
- Each mail's message id is the Resend idempotency key, so a retried notice is not sent twice.
- The contact form goes to `support@nouniq.com`, a Google group. Replies from people go to Google, not to Resend.
- `/subprocessors` and `/privacy` name Resend and Google Workspace.

## Consequences

- If Resend moves `api.resend.com` off Cloudflare, mail fails with "Resend did not answer". Then the network rule needs Resend's new ranges.
- Error messages never carry the key.
- The subprocessor page promises 30 days' notice before a new company gets data. Resend and Google are added before any mail is sent; workspace administrators were not told 30 days ahead.
