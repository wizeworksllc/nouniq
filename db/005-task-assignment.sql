ALTER TABLE kernel.tasks ADD COLUMN assignment_revision integer NOT NULL DEFAULT 1 CHECK (assignment_revision > 0);
GRANT UPDATE (assignee,assignment_revision) ON kernel.tasks TO nouniq_app;
