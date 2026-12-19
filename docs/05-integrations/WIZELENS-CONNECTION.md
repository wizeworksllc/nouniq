# WizeLens ↔ NounIQ optional integration

## Product independence (Decided)

**WizeLens** monitors/diagnoses application behavior. **NounIQ** coordinates people and systems to resolve operational work. Neither depends on the other for core function. WizeLens should be able to integrate with ServiceNow, Jira Service Management or other ITSM vendors, and NounIQ should accept other observability providers.

## Initial integration pattern (proposed)

1. WizeLens emits an authenticated incident/alert signal with stable source + alert IDs.
2. NounIQ integration validates and deduplicates the signal.
3. Configurable rules correlate it with an existing incident or start an incident workflow.
4. Responders receive a concise summary, severity and **link** to diagnostic evidence rather than unnecessary full-copy telemetry.
5. Incident owner manages investigation, communications, human tasks and resolution.
6. NounIQ emits a status/acknowledgment/resolution signal back to WizeLens when enabled and authorized.
7. Source/target mapping prevents feedback loops and treats out-of-order events safely.

## Minimal mapping

| WizeLens concept | NounIQ concept |
|---|---|
| Alert ID | external correlation identity |
| Service/environment | related noun / service context |
| Severity, detected time | incident policy inputs |
| Diagnostics URL | evidence/deep link |
| Alert ongoing/resolved | monitoring status; **not** automatically a completed business incident |
| Acknowledged/responder | optional synchronized status; explicit authority rules |

## Edge cases

An alert storm should coalesce. “Alert resolved” does not necessarily imply customer restoration. Reopened alerts need a correlation policy. Secrecy boundaries prohibit passing raw credentials, customer PII or unredacted exception payloads by default.

## Acceptance tests

No-WizeLens startup works; repeated alerts create no duplicate incidents; malformed signatures are rejected; statuses never bounce infinitely; disconnected webhook can recover with manual replay; permissions constrain incident/diagnostic data.
