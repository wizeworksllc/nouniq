# ADR-034: who hears it when NounIQ stops, and what we do not buy yet

**Status:** Accepted for alerts and operations. The standby choice is still proposed.  
**Date:** 2026-12-21  
**Owner:** Brandon Korous

## Context

NounIQ is live. When it stops, nobody gets a message. The worker had no health check, so a stopped worker held back every email in silence. Both web pods ran on one computer. The database has no standby. The tool for "copy or delete my data" had no safe way to run in production.

## Considered options

**Alerts.** (1) Azure opens the site from two cities and watches the database: about $5 a month. (2) WizeLens: no new cost, but it runs in the same cluster, so it stops together with NounIQ, and NounIQ sends it nothing yet. (3) A timed job in GitHub: free, but GitHub can start it late and turns it off after a quiet time.

**Standby database.** Azure has no standby for the size that we use (Burstable, about $14 a month). (1) Stay, and use the 7-day backup. (2) General Purpose without a standby: about $147 a month. (3) General Purpose with a standby: about $293 a month. Prices are for compute in Central US on this date, before storage.

## Decision

- Alerts: option 1, to support@nouniq.com. `/api/status` says `works` only when the site, the database and the worker are fine, so one check covers all three.
- Standby: option 1 for now. Look again when a customer pays, or when a promise about uptime is written down.
- The cluster starts the worker again when a queue is silent for five minutes.
- Each version puts its two web pods on two computers when there is room.
- A version that fails its checks leaves the history, so a rollback by hand cannot bring it back.
- Personal data requests run through `deploy/Personal-Data.ps1`. The answer never goes into a log.

## Consequences

One city that fails gives no alert. An alert can take about 25 minutes. When the database computer breaks, NounIQ is down until Azure starts it again. A restore from the backup makes a new server and can lose the last minutes. The two web pods can still share one computer when the other one is full.

## Verification

Local proof is in the [kernel milestone](../07-delivery/KERNEL-MILESTONE.md). The rollback worked in production on 2026-12-21, back and forward. The restore from the Azure backup worked the same day. A test alert reached the inbox of support@nouniq.com. The personal data script copied one account in production. Still open: the switch to a restored server.
