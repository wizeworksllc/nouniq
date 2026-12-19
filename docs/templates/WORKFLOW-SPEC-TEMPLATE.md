# Workflow specification: <name>

**Owner:** <team/person>  
**State:** Draft / Reviewed / Published  
**Workflow ID/version:** <id>  
**Service/trigger:** <source>  
**Audience and eligibility:** <roles>

## Intended outcome

What business result is achieved, and how is it verified?

## Input and noun context

List required inputs, classifications, authoritative sources, and which are sensitive.

## Steps and branches

For every node: name, trigger, owner, inputs, decision rules, outputs, due dates, retries, error branch, permissions.

## Exception outcomes

Rejection, cancellation, timeouts, failed actions, contradictory events, duplicate start and incomplete fulfillment.

## Audit / reporting / communications

Which events must be retained, who sees updates, and which metrics indicate success?

## Test cases

Happy path, each branch, authorization failures, restart/replay, accessibility and rollback.

## Signoffs

Process owner, security where required, UX and engineering.
