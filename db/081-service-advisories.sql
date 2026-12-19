-- Immutable publication history. A response records the version actually seen.
CREATE TABLE kernel.service_advisories (
 tenant uuid NOT NULL,id uuid NOT NULL,revision integer NOT NULL CHECK(revision>0),
 definition text NOT NULL,kind text NOT NULL CHECK(kind IN ('incident','maintenance','guide')),
 state text NOT NULL CHECK(state IN ('published','resolved','withdrawn')),
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 body text NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
 starts_at timestamptz,ends_at timestamptz,
 author text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant,id,revision),
 FOREIGN KEY(tenant,definition) REFERENCES kernel.service_directory,
 FOREIGN KEY(tenant,author) REFERENCES kernel.people,
 CHECK(CASE WHEN kind='maintenance' THEN starts_at IS NOT NULL AND ends_at IS NOT NULL AND starts_at<ends_at
       ELSE starts_at IS NULL AND ends_at IS NULL END),
 CHECK(kind<>'guide' OR state<>'resolved')
);
CREATE TABLE kernel.advisory_responses (
 tenant uuid NOT NULL,id uuid NOT NULL,actor text NOT NULL,sequence integer NOT NULL CHECK(sequence>0),
 revision integer NOT NULL,following boolean NOT NULL,helpful boolean,
 responded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant,id,actor,sequence),
 FOREIGN KEY(tenant,id,revision) REFERENCES kernel.service_advisories,
 FOREIGN KEY(tenant,actor) REFERENCES kernel.people
);
ALTER TABLE kernel.service_advisories ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.service_advisories FORCE ROW LEVEL SECURITY;
ALTER TABLE kernel.advisory_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.advisory_responses FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace ON kernel.service_advisories USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
CREATE POLICY workspace ON kernel.advisory_responses USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.service_advisories,kernel.advisory_responses TO nouniq_app;
