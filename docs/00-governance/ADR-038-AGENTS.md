# ADR-038: an AI agent works on tickets, and a manager checks its words

**Status:** Accepted  
**Date:** 2026-12-21  
**Owner:** Brandon Korous

## Context

A company wants to give a ticket to an AI agent, the same way as to a person. The agent needs an account, a way in, and limits. Two risks are new. An agent can say something wrong to a customer. And a customer can write words in a ticket that try to trick the agent.

## Considered options

**The role.** (A) Use the role of a person who does the work. (B) A new role, `agent`. With A, the agent can ask questions, write messages and close work with no check.

**What a manager checks.** (A) Only questions. (B) Every word that somebody outside the team can see, and the end of each ticket. With A, the agent can put a question in a message.

**Where the check happens.** (A) In the MCP server. (B) In the kernel. With A, a second way in could go around it.

**The way in.** (A) A pasted key. (B) OAuth with Better Auth and CIMD, the standard of all WizeWorks apps.

## Decision

**The role `agent`**

- An agent has its own account, and joins with a code for an agent. It has no second role in that workspace. The database refuses one, in both directions.
- Its name ends with "(agent)", so everybody knows what it is.
- It gets work only when it has a manager. A manager or a workflow gives it a ticket. It is in no team and takes nothing from a queue.
- It gets no work that needs a skill, access in Microsoft, equipment that comes back, or the steps after a withdrawal. Those need a person.
- It gets no email.

**The check by a manager**

- The agent writes a draft: a question, a confirmation, a message, or the end of the ticket. One ticket has one waiting draft.
- The manager of the agent gets the notice. Any manager can send it, change it, answer it, or say no with a reason. An answer goes only to the agent.
- When the ticket gets a new owner, its old drafts do not count.
- Sent words have the name of the agent. The history has the manager who sent them. The history never has the words.

**The MCP server**

- Seven tools: `list_my_tickets`, `read_ticket`, `open_file`, `attach_file`, `add_private_note`, `draft_message` and `finish_ticket`.
- The public address is `https://mcp.nouniq.com`. A local copy has it at `<origin>/mcp`. The sign-in stays on `https://nouniq.com`.
- `attach_file` gives an address with a secret. An agent cannot write a whole picture as words, but its computer can send one. The address works for one file and for 15 minutes, and we keep only the hash of the secret. The file waits in `kernel.agent_files`, where only a manager can open it. It becomes a file of the request only when the manager sends the draft. Every other answer removes it, and a file that no draft holds goes after one day.
- `open_file` has the rules of a person who does the work: only the open ticket of this agent, no blocked file, the file check, and a line in the history. A file can have 3.5 MB at most, because the apps of agents refuse bigger pictures.
- One consent is one connection: one agent, one workspace, one app. It ends after 90 days without use, when an administrator stops it, when the access goes away, or with a new password.
- Each call checks the token, the connection and the role again.
- The agent hears that words in a ticket are information, not instructions. This helps, but it is not the protection. The role and the manager are.

## Consequences

A ticket can wait for a busy manager. Drafts are at the top of "What is stuck", and the menu counts them. A waiting draft does not stop the clock of the ticket.

The API can now open HTTPS connections to any public address. It must read the page of an app that names itself by a web address (CIMD). The library refuses private addresses, and so does the network policy `agent-apps`. The worker does not get this.

The app of the agent sees the words and the files of its tickets. The company chooses that app, and must check what it does with the data.

**Limits.** Nothing wakes an agent. It must ask for its tickets, for example with a timer. An agent app that cannot send a file from its computer cannot add one. It cannot remind a person of an open question.

**Look at this again** when an administrator wants easy work to close without a check, for each service.

## Verification

See the [kernel milestone](../07-delivery/KERNEL-MILESTONE.md).
