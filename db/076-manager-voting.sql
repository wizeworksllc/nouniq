-- The current assignment remains a single inbox item. Ballots and the
-- decision advance under the same task lock. Each actor has at most one vote.
ALTER TABLE kernel.tasks ADD COLUMN voting text CHECK(voting IS NULL OR (kind='approval' AND voting IN ('both','majority','unanimous'))),
 ADD COLUMN ballots jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(ballots)='object');
GRANT INSERT(voting),UPDATE(ballots) ON kernel.tasks TO nouniq_app;
