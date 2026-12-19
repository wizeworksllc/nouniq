-- Forecast is a private saved-view namespace, never a membership role.
ALTER TABLE kernel.saved_views DROP CONSTRAINT saved_views_role_check;
ALTER TABLE kernel.saved_views ADD CONSTRAINT saved_views_role_check
  CHECK(role IN ('initiator','provider','manager','designer','forecast'));
ALTER TABLE kernel.approval_groups ADD COLUMN retired boolean NOT NULL DEFAULT false;
GRANT UPDATE(retired) ON kernel.approval_groups TO nouniq_app;
