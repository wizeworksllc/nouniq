# Product and design principles

1. **Enterprise without the complexity.** Maintain depth and governance but eliminate unnecessary user-facing overhead.
2. **Workflow-first, outcome-driven.** Orchestration is the system of work; tickets are only one representation.
3. **Meet users at intent.** Let people start with their need, not administrative taxonomy.
4. **Progressive disclosure.** Show what matters to the role and step; let authorized experts inspect everything.
5. **Humans are first-class.** An approval, question, physical repair, or collaboration is as real as a webhook.
6. **No mystery automation.** Show why routing, approval, and decisions occurred; make failures debuggable.
7. **Strong defaults, meaningful override.** A simple process starts simply; advanced branches remain available.
8. **One operational truth, multiple perspectives.** Roles see different experiences over the same governed records.
9. **Delegated autonomy with boundaries.** Local departments can own work within centralized policies.
10. **Integration without lock-in.** APIs and events should support any appropriate system, including WizeLens.
11. **AI optional, never authoritative by accident.** Human and policy controls remain explicit.
12. **Accessible, fast, and boringly reliable.** Performance, keyboard access, notification delivery and recoverability are product features.

## Design review veto questions

- Does this require a requester to understand internals only an administrator needs?
- Did a routine admin task just become a specialist project?
- Is any new field or screen required to deliver the outcome or satisfy governance?
- Can a person understand what happened, who owns it, and what comes next?
- Can the same task be completed without AI or a vendor-specific integration?
- Can this design be tested with a real workflow instead of a static screenshot?
