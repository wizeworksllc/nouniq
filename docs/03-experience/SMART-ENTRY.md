# Smart entry and request intake

## User goal

“Tell NounIQ what I need and be asked only for information that is necessary.” Smart does **not** require an LLM.

## Candidate flow

1. Accept free-text query, or choose recognizable suggested services.
2. Search eligible catalog for likely service and show transparent options when uncertain.
3. Load the appropriate service-specific question policy.
4. Prefill identity, location, device or team only with permission and visible edit controls.
5. Ask minimal relevant questions; provide examples and explain why data is needed.
6. Show a plain-language request summary and submit.
7. Start workflow execution; show receipt, owner/next action and updates.

## Routing model (proposed)

Rule-backed matching first: exact catalog terms, synonyms, context and department eligibility. Optional AI classification may suggest but must not invent service authorization. Ambiguous or low-confidence queries go to a clear chooser or human triage; never silently place sensitive requests in the wrong process.

## Required exceptions

No match; service unavailable; requester lacks eligibility; existing duplicate; mandatory emergency path; offline/slow connection; email with unknown sender; attachment too large/unsafe; multi-request description.

## Form guardrails

Avoid priority, assignment group, service category and SLA choices unless the user legitimately must choose. Required fields must be policy-justified. Preserve progress on browser refresh and provide edit/cancel when permitted.

## Measurement

Abandonment, time-to-submit, matching correction rate, requester questions asked, repeated information, reclassification, first-contact resolution and accessibility defects.
