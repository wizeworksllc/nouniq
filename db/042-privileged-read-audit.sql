CREATE INDEX workspace_access_events ON kernel.events(tenant,actor,event,node,occurred_at DESC)
  WHERE run IS NULL;
