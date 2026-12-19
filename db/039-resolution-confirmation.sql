ALTER TABLE kernel.tasks ADD COLUMN confirmation_required boolean NOT NULL DEFAULT false;
ALTER TABLE kernel.clarifications ADD COLUMN confirmation boolean NOT NULL DEFAULT false,
  ADD COLUMN verdict text CHECK(verdict IN ('confirmed','needs_work')),
  ADD CHECK((confirmation AND answer IS NOT NULL)=(verdict IS NOT NULL));
GRANT UPDATE(verdict) ON kernel.clarifications TO nouniq_app;
CREATE INDEX confirmation_by_task ON kernel.clarifications(tenant,run,node,asked_at DESC,id DESC) WHERE confirmation;
