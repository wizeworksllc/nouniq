# ADR-010 · Discover work by queue and due time

**Proposed for engineering and security review**  
December 12, 2026

## Context

Five worker loops used to visit every workspace on every pass. On a development database with 1,942 workspaces, ten synthetic submissions took about 19 seconds to all reach a provider queue. This exceeded the browser check's 15-second limit. Most visits checked for work that was absent or scheduled for later.

## Considered options

- Increasing poll concurrency competes with interactive sessions for database connections. It still spends work on idle tenants.
- Sending notifications on state changes could reduce pickup delay. Scheduled starts, expiring grants, lease recovery and missed notifications would still require a durable sweep.
- Querying eligible queues first uses the existing database. The discovery predicates must stay aligned with each claim operation.

## Decision

Migration 051 adds a restricted function that returns distinct workspace IDs to the worker host. It uses static SQL, an explicit system search path and a worker-role membership check. The host supplies the worker actor from its process configuration. No HTTP endpoint accepts a worker principal or lists these queues.

The workflow loop checks ready cursors, expired waits, parents whose children have settled, schedules, deadlines, coverage boundaries and expired early signals. Receipt, directory, webhook and mail loops discover due jobs or expired leases independently. Disabled subscriptions and paused directory connections are excluded. Future and human waits remain stored. Discovery reads a snapshot and reserves no work.

Every operation still runs the existing access check, row locks, lease and retry rules and tenant-scoped audit transaction. A job committed just after discovery becomes eligible on a later pass. The worker retains bounded rounds, backoff, and the explicitly configured single-workspace path.

## Consequences

Developers must extend discovery when introducing another source of work. A predicate that is too narrow can strand a job. A predicate that is too broad can waste worker time. The function is a privileged boundary and must never return customer content. The application database role must not be issued to end users. Review execution plans again as the number of active tenants and pending rows grows.

## Verification

[Discovery tests](../../test/worker-discovery.test.ts) cover permissions, timing, independent queues, expired leases, due schedules, disabled subscriptions, pending signals and partial joins. [Manager coverage](../../test/approval-coverage.test.ts) checks both coverage boundaries after downtime. [Worker polling](../../test/worker-poll.test.ts) checks ordering and failure recovery. The [phone-width browser test](../../scripts/browser-queue-mobile.mjs) retains the 15-second limit and measures ten fresh starts through a visible second page.
