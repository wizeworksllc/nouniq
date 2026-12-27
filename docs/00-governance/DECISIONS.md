# Decision register

The **Decided** entries below reflect explicit direction in the product conversation; they are not claims that engineering has implemented them.

| ID | State | Decision | Implication |
|---|---|---|---|
| D-001 | Decided | Working name **NounIQ** | Product naming is established for design; formal legal clearance remains separate. |
| D-002 | Decided | **Enterprise without the complexity** | Full capability, intuitive experience; never market as crippled/lightweight enterprise. |
| D-003 | Decided | **Workflow-first** rather than ticket-first | Workflow definitions/executions are core; tickets and requests serve the workflow. |
| D-004 | Decided | One intelligent/simple entry point | Entry adapts to intent and context; no unnecessary request taxonomy for users. |
| D-005 | Decided | Distinct experiences by role | Requester, service provider, manager, administrator. |
| D-006 | Decided | Visual drag-and-drop workflow design | Human tasks and automated actions both first-class. |
| D-007 | Decided | Noun context: person, place, thing, process | Conceptual narrative and potential domain model, not a forced UI taxonomy. |
| D-008 | Decided | Independent of WizeLens, optionally connected | Open integration both ways; no technical or commercial dependency. |
| D-009 | Decided | Selected original logo #8, “Nouns in Action” | Four deliberately different outer silhouettes in 2×2 arrangement; preserve symbolism and proportions. |
| D-010 | Decided | Selected brand board | Slate/Teal/Ochre/Aubergine/Ivory, Inter, four-symbol story, restrained professional feel. |
| D-011 | Decided | `.com` required | Owner reported nouniq.com available; live availability is not independently confirmed in this document. |
| D-012 | Decided | NounIQ is not synonymous with embedded generative AI | Business intelligence, context and workflow rules can work independently of AI. |
| D-013 | Decided · 2026-12-11 | Use Better Auth for localhost user authentication. Store salted password hashes. | The kernel derives human actor IDs from verified sessions. The current development and test environment runs on the owner’s machine. See [ADR-002](ADR-002-LOCAL-AUTH.md). |
| D-014 | Decided · 2026-12-11 | Use SilicaUI for the localhost product interface. | All four role views and account pages share NounIQ theme tokens. See [ADR-003](ADR-003-DESIGN-SYSTEM.md). |

## Delivery scope

**D-015 · Decided · 2026-12-11.** The owner directed engineering to build the full NounIQ platform through completion. Milestones set implementation order. Docker Desktop and localhost describe the current development and test environment. Track unfinished capabilities against the [platform scope](../02-product/PLATFORM-SCOPE.md) and PRD. Production rollout remains a separate decision.

## Proposed decisions awaiting ratification

| ID | State | Proposal | Owner decision required |
|---|---|---|---|
| P-001 | Proposed | Start with internal service management for ~50–1,000 employee organizations | Target customer segment, verticals |
| P-002 | Proposed | SaaS multi-tenant launch, with tenant isolation in data and runtime | Hosting/deployment strategy |
| P-003 | Proposed | Versioned execution engine with event persistence | Technology choices and guarantees |
| P-004 | Proposed | Initial native email + portal intake | Which connectors and channels at launch |
| P-005 | Proposed | Bring-your-own provider optional AI assistance | Product packaging, privacy, approved providers |
| P-006 | Proposed | API-first integration with webhooks, OpenAPI. MCP for agents is decided in D-029 | Public API security and maturity |
| P-007 | Proposed | No deployment deadline or price committed yet | Resource and customer validation |

## Change process

A change to a Decided item requires a dated decision record, rationale, affected docs, and owner approval. Proposals become decisions only after they are explicitly approved. Product scope, security, tenancy, data retention and service-level guarantees require written acceptance criteria.

**D-016 Decided 2026-12-18.** Deploy NounIQ on Sparx AKS at nouniq.com and www.nouniq.com. Defer Entra integration. See [ADR-025](ADR-025-SPARX.md).

**D-017 Decided 2026-12-19.** The app follows the 58 approved [boards](../03-experience/designs), with plain words, SilicaUI controls and every earlier tool. See [ADR-026](ADR-026-REDESIGN.md).

**D-018 Decided 2026-12-20.** The limit of what we pay, the court, the United States as the only market, and who pays for a claim. See [ADR-027](ADR-027-LEGAL-PAGES.md).

**D-019 Decided 2026-12-19.** A merge to `main` releases NounIQ through GitHub. See [ADR-028](ADR-028-AUTOMATED-RELEASE.md).

**D-020 Decided 2026-12-20.** The website shows real screens, says what is missing, and follows a list of words that we do not use. See [ADR-029](ADR-029-WEBSITE.md).

**D-021 Decided 2026-12-20.** Each support page has its own host, `<name>.nouniq.support`. The old path sends people there. See [ADR-030](ADR-030-SUPPORT-ZONE.md).

**D-022 Decided 2026-12-20.** A company connects its own address with one CNAME at any DNS provider. Cloudflare for SaaS makes the certificate. A company on Cloudflare can let NounIQ add the record with a key that NounIQ uses once. See [ADR-031](ADR-031-OWN-ADDRESS.md).

**D-023 Decided 2026-12-20.** NounIQ sends mail through Resend's HTTPS API from notifications@nouniq.com. The contact form goes to support@nouniq.com. See [ADR-032](ADR-032-RESEND-MAIL.md).

**D-024 Decided 2026-12-21.** Every NounIQ email uses one template: design D, "cards and numbers", drawn with the SilicaUI email engine, with a plain text part and a "More help" list that goes to the right owner first. See [ADR-033](ADR-033-EMAIL-TEMPLATE.md).

**D-025 Decided 2026-12-21.** Azure watches NounIQ from outside and sends alerts to support@nouniq.com, for about $5 a month. Still proposed: the database gets no standby yet. See [ADR-034](ADR-034-LAUNCH-OPERATIONS.md).

**D-026 Decided 2026-12-21.** A team lead reads and answers customer questions, with their files. Answers marked "only the worker sees this" stay hidden, and requests from employees stay with the person who does the job. See [ADR-035](ADR-035-CUSTOMER-CONVERSATION.md).

**D-027 Decided 2026-12-21.** A person can change the email of an account with a password and a code to the new address. The old address can undo it for 7 days. Administrators see it in the history, and nothing is blocked. See [ADR-036](ADR-036-EMAIL-CHANGE.md).

**D-028 Decided 2026-12-21.** A new account needs a code from its inbox. An administrator can let in only the email addresses of a list, and can make a code for one other person. The list is off at first and takes no access away. See [ADR-037](ADR-037-EMAIL-LIST.md).

**D-029 Decided 2026-12-21.** An AI agent can work on tickets with its own role and account. It connects through MCP. A manager reads every word before a customer does, and checks each finished ticket. Nothing wakes an agent yet. See [ADR-038](ADR-038-AGENTS.md).

**D-030 Decided 2026-12-22.** People has everybody at the company, also a person who never signs in. NounIQ sends an invite by email, and the person joins with the link. See [ADR-039](ADR-039-PEOPLE-AND-INVITES.md).

**D-031 Decided 2026-12-22.** Every workspace page follows the page standards and the version 2 boards: one rule for what opens where, tables with search, filters and pages, dense work pages, and usual names. See [ADR-040](ADR-040-PAGE-STANDARDS.md).

**D-032 Decided 2026-12-22.** One sidebar shows all pages that a person can open, in the groups Work, Directory, Manage and Review, with Settings at the bottom. Directory has People, Places, Things and Processes. See [ADR-041](ADR-041-SIDEBAR.md).

**D-033 Decided 2026-12-22.** Everybody can ask for something for another person. The manager of the person who needs it decides. A person without an account gets news by email, with a private link to that one request. See [ADR-042](ADR-042-REQUESTS-FOR-OTHERS.md).

**D-034 Proposed 2026-12-27.** A new workspace can send 25 invites by email in 24 hours, and 250 after a week. Names with money or a web address do not go out. An operator can lock an account. See [ADR-043](ADR-043-INVITE-LIMITS.md).

**D-035 Proposed 2026-12-27.** The staff of WizeWorks can see workspaces and accounts, lock an account, stop the invites of a workspace, and give a workspace its own number of invites, from admin.wize.works. They cannot see requests, files or messages. See [ADR-044](ADR-044-OPERATOR-CONSOLE.md).

**D-036 Proposed 2026-12-27.** A new workspace can invite 3 people by email. Each person who joins gives 1 more, and after 3 joined only the limits of a day apply. See [ADR-045](ADR-045-FIRST-INVITES.md).
