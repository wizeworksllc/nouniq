ALTER TABLE kernel.workspaces ADD COLUMN directory_paused boolean NOT NULL DEFAULT false,
 ADD COLUMN directory_revision integer NOT NULL DEFAULT 0,
 ADD COLUMN directory_changed_at timestamptz,ADD COLUMN directory_reason text;
GRANT UPDATE(directory_paused,directory_revision,directory_changed_at,directory_reason) ON kernel.workspaces TO nouniq_app;
