ALTER TABLE kernel.runs ADD COLUMN priority smallint NOT NULL DEFAULT 1 CHECK(priority BETWEEN 0 AND 3),
  ADD COLUMN priority_revision integer NOT NULL DEFAULT 1 CHECK(priority_revision>0);
GRANT UPDATE(priority,priority_revision) ON kernel.runs TO nouniq_app;
