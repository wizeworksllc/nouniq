# Reference interaction sequences

## Employee requests software

```mermaid
sequenceDiagram
  participant U as Employee
  participant P as NounIQ Portal
  participant W as Workflow Engine
  participant M as Manager
  participant A as IT Agent
  participant C as Identity/Software Connector
  U->>P: I need access to software
  P->>U: Ask only required access details
  U->>P: Submit
  P->>W: Start published workflow version
  W->>W: Check policy and entitlement
  alt Approval required
    W->>M: Create approval work item
    M->>W: Approve or reject
  end
  alt Approved / no approval required
    W->>C: Provision with idempotency key
    alt Automated provisioning failed
      W->>A: Create safe manual fulfillment task
      A->>W: Verify completion
    else Provision succeeded
      C-->>W: Provision result
    end
    W->>P: Outcome and timeline update
    P->>U: Confirm access
  else Rejected
    W->>P: Explain rejection appropriately
    P->>U: Display outcome
  end
```

## Observability incident

```mermaid
sequenceDiagram
  participant L as WizeLens
  participant G as NounIQ Integration Gateway
  participant W as Workflow Engine
  participant R as Responder
  L->>G: Signed alert event with stable external ID
  G->>G: Authenticate, deduplicate, correlate
  G->>W: Start/update incident workflow
  W->>R: Assign work + diagnostics deep link
  R->>W: Acknowledge / investigate / resolve
  W-->>G: Optional status event
  G-->>L: Signed correlated update
```

The diagrams communicate proposed behavior, not proof of implemented features. Build explicit exception tests for every branch.
