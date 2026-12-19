# ADR-007 · Updates across signed workflow bundles

**Status** Proposed operating policy, implemented for evaluation  
**Date** December 12, 2026  
**Owner** NounIQ engineering, with product owner review pending

## Context

One publication can pin several child workflows. Administrators can change imported definitions for their own teams while existing requests continue on the versions they started with.

## Considered options

Copying the whole package under a new name preserves the originals and requires a manual service cutover. Replacing every existing draft simplifies an update and can overwrite local work. Comparing the previous mapped source with the destination and the incoming publication allows administrators to resolve competing changes before they take effect.

## Implementation

A signed import stores the mapped source graph, its workspace publisher, and the destination workflow family. A draft update preserves independent edits. A competing edit to the same field requires an explicit choice. Unknown historical baselines require a whole-workflow choice. The administrator can review new dependencies, removed links, and ambiguous destination mappings when several versions of one source appear in a bundle.

The update rechecks publisher trust and the review token in the database transaction. A single publication transaction can promote every reviewed revision in dependency order. Changes to inputs, mapped child versions or authorization can prevent publication. Requests already running keep their original pins. Earlier dependencies remain available for their published versions.

## Verification

The integration test covers stale updates, a failed publication after the first dependency write, concurrent application, and execution on both the old and new pins. The browser walkthrough resolves a local conflict, preserves another local edit and publishes the family. Operator custody of the publisher key remains an organizational decision. [Package regression](../../test/workflow-package.test.ts) · [Browser walkthrough](../../scripts/browser-source.mjs)
