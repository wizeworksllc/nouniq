ALTER TABLE kernel.runs ADD COLUMN wake_at timestamptz, ADD COLUMN waiting_signal text,
  ADD COLUMN blocked_reason text, ADD COLUMN parent uuid, ADD COLUMN parent_node text, ADD COLUMN request_type text,
  ADD FOREIGN KEY(tenant,parent) REFERENCES kernel.runs(tenant,run),
  ADD CHECK((parent IS NULL)=(parent_node IS NULL));
CREATE INDEX child_runs ON kernel.runs(tenant,parent,parent_node) WHERE parent IS NOT NULL;
CREATE INDEX due_waits ON kernel.runs(tenant,wake_at) WHERE state='waiting' AND wake_at IS NOT NULL;
GRANT UPDATE(wake_at,waiting_signal,blocked_reason,parent,parent_node,request_type) ON kernel.runs TO nouniq_app;
