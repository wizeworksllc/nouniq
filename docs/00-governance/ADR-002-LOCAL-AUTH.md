# ADR-002 · Better Auth on localhost

**Accepted by the owner on 2026-12-11.** The current delivery environment is Docker Desktop on localhost. Hosted deployment and customer federation are deferred.

## Decision

Use Better Auth with the PostgreSQL adapter for interactive accounts, email/password verification and database-backed sessions. The kernel accepts a human actor ID from the server-verified session. Provider membership and assignment are checked when reading or completing work. Registration creates no membership. Workers have distinct local service identities.

Better Auth manages password creation and verification with salted scrypt. Sign-in forms submit by POST. Application error logging omits request bodies and database parameters. A generated signing key is held in a restricted Docker volume. Sign-out revokes the session. [Better Auth password handling](https://better-auth.com/docs/authentication/email-password) and [PostgreSQL adapter](https://better-auth.com/docs/adapters/postgresql).

The former demo credentials were PostgreSQL service passwords. Local database connections now use peer authentication over a private Unix socket. The existing development volume is upgraded in place and the migration clears the legacy database-role password verifiers. Auth tables live in a separate schema. Only the schema setup and fixture runner can use the database owner role. This local setup assumes trusted access to Docker Desktop.

## Alternatives and consequences

A custom credential store would duplicate hashing, session and cookie logic. The existing fixture actors remain useful for deterministic engine tests. They have no interactive login. Email verification, recovery mail and the broader role-specific workspaces remain future local increments.

## Verification

The [HTTP/database test](../../test/auth.test.ts) creates two accounts with the same generated password, compares the stored hashes, verifies each credential, rejects an incorrect password, and tests membership and assignment using signed-in sessions. It confirms that a revoked cookie cannot access the queue and that the kernel records the verified actor on completion. The [quickstart](../../README.md) exercises the same application locally.
