# Major risks and controls

| Risk | Why it matters | Proposed mitigation |
|---|---|---|
| Visual builder becomes another specialist tool | Violates core promise | Template-first UX and moderated nontechnical user tests |
| Workflow complexity migrates into configuration | Hidden cost to admins | Reusable business-oriented blocks; progressive disclosure |
| Overgeneralized noun model | Slows delivery | Minimal typed context model first; extend via explicit customer needs |
| Lost or duplicate side effects | Enterprise reliability risk | Durable events, outbox/inbox, idempotency and failure queues |
| Weak access separation | Unacceptable confidentiality risk | Tenant/ABAC design, adversarial security tests |
| Scope creep into full ServiceNow | Delays useful pilot | Trace work to approved product requirements and review new proposals with the owner |
| Alert storms through integrations | Swamps operators | Correlation, suppression, throttling and routing policies |
| AI makes incorrect decisions | Trust and authorization failure | Optional assistance only, validated decisions and human confirmation |
| Branding drifts from selected mark | Weakens identity/owner trust | Fixed reference artwork, vector approval gate, asset QA |
| Unsubstantiated enterprise claims | Sales and legal exposure | Evidence register, no compliance or benchmark claims without validation |
| Migration friction prevents adoption | Commercial barrier | Import mapping, parallel-run and source history policies |
