# The operator API

The console of WizeWorks (`admin/` in `wizeworksllc/wizeworks`) calls this. See [ADR-044](../00-governance/ADR-044-OPERATOR-CONSOLE.md).

- Address in the cluster: `http://nouniq-operator.nouniq.svc.cluster.local`
- Every call has `x-nouniq-operator-token` and `x-nouniq-operator-email`. A wrong token gets 401.
- A problem is `{"error":"<sentence>"}`. Lists have `total` and at most 50 `items`. `offset` gives the next ones.

In the `invites` of a workspace, `limit` is for 24 hours. `firstLeft` is how many more people a new workspace can
invite before somebody joins, or `null` when that rule does not apply ([ADR-045](../00-governance/ADR-045-FIRST-INVITES.md)).

| Call | What it does |
|---|---|
| `GET /internal/operator/workspaces?q=&show=&offset=` | Workspaces, the newest first. `q`: a name, an id, or a part of the email of the owner. `show`: `sending` or `stopped` |
| `GET /internal/operator/workspaces/:id` | One workspace, with up to 50 accounts and the last 20 actions |
| `POST /internal/operator/workspaces/:id/invites` | `{"stopped":true,"limit":null,"note":""}`. Stopping cancels each emailed invite that waits. `limit` is 1 to 5000 a day, or `null` for the normal rule. Answers `{"canceled":3}` |
| `GET /internal/operator/accounts?q=&show=&offset=` | Accounts, the newest first. `q`: a name or an email. `show`: `locked` |
| `GET /internal/operator/accounts/:id` | One account, with its workspaces and the last 20 actions |
| `POST /internal/operator/accounts/:id/lock` | `{"locked":true,"note":""}`. Locking ends all sign-ins and agent connections. Answers `{"changed":true}` |
| `GET /internal/operator/log?offset=` | What operators did, the newest first |
