# Request experience and draft activity

## Requesters

In **My requests**, find a saved draft by title or service. The status filter identifies drafts inactive for seven days, newer service versions and services you can no longer start. Resume a draft to review it. Unavailable drafts retain their contents until discarded or removed under workspace retention rules.

Open a closed request and expand **Rate this service**. Choose satisfaction with the outcome and ease of getting help, each on a scale from one to five. **Save ratings** records both. Reopen **Your service ratings** to change or remove them. **Still need help?** remains a separate follow-up action.

Portal customers have the same rating controls under **My tickets** after verifying their email and opening their own closed ticket.

## Managers

Open **Reports**, expand the service report if needed, and select **Request experience and ratings** under **Step performance**. Choose 7, 14, 30 or 90 days in **Performance period**. The reporting window includes today in UTC.

- **Draft activity** covers actions during the period and separately shows all currently saved and inactive drafts. A draft can be started in one period and submitted in another. Opening the suggested service while saving the original creates two drafts. The channel filter applies. Clear the service search to see draft counts, which are collected only at channel level.
- **First human response** includes top-level requests opened in the period. The median and 90th percentile use only requests with a recorded human response on the main workflow. Automated closure, assignment and child work are excluded from the response time. Expand **Awaiting response** for the oldest 25 open requests per row. Select **Review** to open the matching operational queue.
- **Outcomes and feedback** counts completed, declined and cancelled requests as closed. Linked follow-ups and requests for more work count distinct originals. Satisfaction is the percentage of ratings at four or five. Ease is the mean score. Both require three distinct respondents within the row. Ratings are optional and the report includes coverage.
- **Download experience CSV** exports the filtered service or topic results. Times are in seconds. Suppressed scores and missing times are blank. The export omits request identifiers, notes and individual ratings. Draft totals are separate from the per-service export.

See [ADR-024](../00-governance/ADR-024-REQUEST-EXPERIENCE.md) for metric definitions and limitations.
