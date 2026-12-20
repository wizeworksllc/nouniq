# ADR-028: A merge to main releases NounIQ

**Status:** Accepted as the direction. The owner asked for automated releases that fit the WizeWorks infrastructure.  
**Date:** 2026-12-19  
**Owner:** Brandon Korous

## Context

Release r084-01 went from one computer to the cluster. The repository had no workflow and no identity in Azure, so a merge did nothing. The other WizeWorks products release from GitHub.

## Considered options

1. Keep the manual scripts. One computer and one person hold the only way to release, and nothing shows what is live.
2. Write a new release in the shape of another product. This repeats work that is tested already.
3. Let GitHub run the scripts that we have. Chosen.

## Decision

- A pull request runs the full acceptance command and builds both release images.
- A push to `main` runs the type check and the database tests, then `deploy/Build.ps1`, `deploy/Release.ps1` and the checks. Changes to documents alone do not release.
- If a step fails after the rollout starts, the workflow puts back the version that ran before. The database stays at the new version, so each migration must also work with the version before it.
- GitHub signs in to Azure with OIDC. No cloud key is stored. Azure trusts only the `production` environment, and that environment accepts only `main`.
- The identity can read the NounIQ vault, push to the NounIQ registry and get cluster credentials. It comes from `terraform/bootstrap-azure/nouniq.tf` in wize-infrastructure.

## Consequences

- A merge is a release. A person must finish the list "Before the public pages go live" in the [release guide](../../deploy/README.md) before the merge, not after it.
- The cluster uses one administrator certificate for each person and pipeline that signs in. A product release can reach the namespaces of the other products. This is the same for all products and is a subject for wize-infrastructure.
- The shared release of wize-infrastructure manages the database, vault, registry and DNS records, as it does for the other products. This replaces the separate Terraform state of [ADR-025](ADR-025-SPARX.md). The four generated secrets stay only in the vault.

## Verification

See the [milestone](../07-delivery/KERNEL-MILESTONE.md).
