# Accessibility, language and trust

## Target

Design and test toward **WCAG 2.2 Level AA**; a target is not a certification claim. Include screen reader, keyboard-only, touch, zoom, reduced-motion, high-contrast and cognitive load tests in release gates.

## Interaction rules

- Every graph operation must have a non-drag keyboard alternative.
- Errors identify the problem, where it occurred, and the next action.
- Use concise labels and explanatory copy; do not rely only on icon or color.
- Timer countdowns should not distract or surprise users; convey deadlines in text.
- Request status should describe real-world action: “Waiting for purchasing approval,” not merely `Pending`.
- Confirmation actions distinguish “submitted”, “queued”, “approved” and “completed”.
- Communication must clearly separate private internal notes and requester-visible messages.

## Content patterns

Use verbs and outcomes: “Request access,” “Approve purchase,” “Complete setup.” Avoid exposing `assignment_group`, `state_code`, `catalog_item` or technical run identifiers in normal requester copy. Give a plain-language rationale for sensitive fields.

## Internationalization readiness

Store user-facing copy in message catalogs; use locale-aware dates, pluralization and business calendars. Design for text expansion. Decide supported languages before launch and test each with real users.
