# ADR-035: A team lead reads and answers customer questions

**Status:** Accepted · 2026-12-21  
**Owner:** Brandon Korous

## Context

ADR-017 keeps the answers of a request with the person who does the job. A team lead saw only team notes on a customer question, even when the lead had the job, and the Files box failed with "Run unavailable". The owner expected the whole conversation there, as in most help desks. Customers and staff also need more than plain text to describe a problem.

## Decision

- On a question from the support page, every manager of the workspace reads the words, the files and the messages. A manager can answer the customer, also when somebody else has the job.
- Answers to questions marked "only the worker sees this" stay hidden from managers.
- Requests from employees keep the rule of ADR-017. They can be private.
- Messages and the first words of a question use the format of `src/rich-text.ts`: a small, safe subset of Markdown that never reads HTML.
- A picture in a message is a file of the same request. The message holds only its id, and the server refuses an id that is not with the request.

## Consequences

- A message can be up to 20,000 letters. Pictures count toward the ten files of a request.
- A message from a manager reaches the customer the same way as one from the worker, and it counts as the first answer.
- Team notes stay plain text in their own tab, so a note cannot go to the customer by mistake.
