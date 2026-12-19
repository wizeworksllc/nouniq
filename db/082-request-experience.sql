-- One current response per root request. Removal erases the scores but retains the edit counter.
CREATE TABLE kernel.request_ratings (
 tenant uuid NOT NULL,run uuid NOT NULL,revision integer NOT NULL CHECK(revision>0),
 satisfaction smallint, ease smallint,updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant,run), FOREIGN KEY(tenant,run) REFERENCES kernel.runs,
 CHECK((satisfaction IS NULL)=(ease IS NULL)),
 CHECK(satisfaction BETWEEN 1 AND 5 AND ease BETWEEN 1 AND 5)
);
ALTER TABLE kernel.request_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.request_ratings FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace ON kernel.request_ratings USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT,UPDATE(revision,satisfaction,ease,updated_at) ON kernel.request_ratings TO nouniq_app;
CREATE INDEX experience_starts ON kernel.events(tenant,occurred_at,run) WHERE event='run.started';
CREATE INDEX experience_responses ON kernel.events(tenant,run,occurred_at)
 WHERE event IN ('provider.message','information.requested','task.completed','approval.approved','approval.rejected');
