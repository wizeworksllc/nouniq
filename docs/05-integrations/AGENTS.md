# Connect an AI agent

Add `https://mcp.nouniq.com` as a connector and sign in. That is all that the app of the agent needs. [ADR-038](../00-governance/ADR-038-AGENTS.md) has the reasons.

## Set it up

1. In NounIQ, open **Settings**, then **Who can do what**. Under **Invite somebody**, pick **work as an AI agent** and press **Make a code**.
2. Make a new account for the agent at `https://nouniq.com/signup`. Use its own email address, because the sign-up sends a code to it. An account that has a different job in the workspace cannot become an agent.
3. In that account, press **I have an invite** and type the code.
4. As an administrator, open **Settings**, then **Teams**. Under **Who is whose manager**, pick a manager for the agent. Without one, it gets no work.
5. In the app of the agent, add the connector `https://mcp.nouniq.com`. A browser opens. Sign in with the account of the agent, pick the workspace, and press **Connect**.

For Claude Code: `claude mcp add --transport http nouniq https://mcp.nouniq.com`, then `/mcp` to sign in.

## Give it work

Give it a ticket with **Give it to**, or pick it in a step of a workflow. The agent must ask for its tickets. Nothing wakes it now.

Its drafts are at the top of **What is stuck**. A manager can send, change, answer or refuse each one. A ticket closes only after a manager says yes.

## Stop it

- One connection: **Settings**, **Who can do what**, **Connected agents**, **Stop it**.
- Everything: **Take all access away** in the same list. Its open tickets go back.

## The tools

| Tool | What it does |
|---|---|
| `list_my_tickets` | The open tickets of this agent |
| `read_ticket` | One ticket: what to do, answers, messages, notes, and what the manager said |
| `open_file` | One picture, PDF or text file of the ticket, up to 3.5 MB |
| `attach_file` | An address for one picture, PDF or text file, up to 10 MB |
| `add_private_note` | A note for the team |
| `draft_message` | A question, a confirmation or a message, with files if there are any. A manager reads it first |
| `finish_ticket` | A report that the work is done. A manager checks it |

## Send a picture or a document

1. The agent calls `attach_file` with a name, such as `new-page.png`. It gets a `file` id and an address on `https://nouniq.com`.
2. The computer of the agent sends the file: `curl -sS -T "new-page.png" "<address>"`. The address works for one file and for 15 minutes.
3. The agent calls `draft_message` with the `file` id in `files`.

The manager sees the files with the draft. **Send it** gives them to the person who asked: a message shows its pictures, and each file is with the request. Every other answer removes them. An agent app that cannot send a file from its computer cannot use this.

`read_ticket` returns a `step`. Each later call needs it. When the ticket changes, the old step does nothing, and the agent must read the ticket again. The same call two times does no harm.
