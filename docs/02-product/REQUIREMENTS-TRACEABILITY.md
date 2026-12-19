# Requirements-to-test traceability

| Promise | Source | Implementation area | Core test |
|---|---|---|---|
| Workflow-first | D-003 | Engine, editor, domain | New execution creates appropriate work without ticket prerequisite |
| Smart single entry | D-004 | Intake, catalog | Requester reaches outcome without internal classification |
| Role-specific experience | D-005 | UX, RBAC | Different roles see only relevant actions and safe context |
| Visual configuration | D-006 | Builder | Admin can edit, validate, publish, rollback |
| Noun context | D-007 | Context/domain | Person/place/thing/process links appear where useful |
| Independent WizeLens integration | D-008 | Events and adapters | No dependency, signed correlation, no loops |
| Correct brand mark | D-009 | Brand assets | Four differing silhouettes preserved against reference |
| Enterprise controls | D-002 | Security, audit, architecture | Policy, evidence, resilience and data isolation verified |

## Process

Each PRD requirement gets an owner, test IDs and release status in the implementation tracker. No “complete” status without observed evidence, negative tests for security-critical requirements, and an owner signoff.
