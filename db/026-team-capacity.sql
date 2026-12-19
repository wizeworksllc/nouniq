ALTER TABLE kernel.team_members
  ADD COLUMN work_slots integer CHECK(work_slots BETWEEN 0 AND 1000),
  ADD COLUMN allocation_revision uuid NOT NULL DEFAULT gen_random_uuid();
GRANT UPDATE(work_slots,allocation_revision) ON kernel.team_members TO nouniq_app;
CREATE INDEX open_team_work ON kernel.tasks(tenant,team) WHERE team IS NOT NULL AND completed_by IS NULL AND cancelled_at IS NULL;
