# Notifications and conversations

## Channels (proposed)

Portal/in-app and email at first release; chat/SMS/voice connectors later based on demand. The same request should have one consistent conversation history while respecting private vs external messages.

## Events worth communicating

Received; action required; assigned/handed off; approved/rejected; clarification needed; deadline risk; completed; failed and recovery in progress. Requests should receive understandable state, owner and next step rather than internal IDs.

## Delivery rules

- Use transactional event/outbox dispatch with deduplication.
- Honor user preferences and critical-channel overrides approved by tenant policy.
- Avoid notification storms from repeated step retries or high-volume alerts.
- Verify inbound email sender identity and thread correlation; do not treat subject-line similarity as sufficient authorization.
- Use templates with accessible plain-text fallbacks and localization readiness.
- Make requester-visible messages distinct from internal comments at data and UI layers.
- Record delivery attempts, failures and suppression reasons without exposing secrets.

## Human factors

An approval should offer a safe and authenticated path to act. A finished execution may not mean the requester outcome has been verified; language must distinguish those cases.
