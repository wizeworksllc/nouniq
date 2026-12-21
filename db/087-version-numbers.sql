-- People see a version number that counts the versions that went live: 1, 2, 3.
-- The key of a version stays the number of the draft save that became it, because pins, runs and packages use that key.
ALTER TABLE kernel.versions ADD COLUMN number integer;
UPDATE kernel.versions v SET number=n.number FROM (
  SELECT tenant,definition,version,row_number() OVER (PARTITION BY tenant,definition ORDER BY version)::int AS number FROM kernel.versions) n
  WHERE (n.tenant,n.definition,n.version)=(v.tenant,v.definition,v.version);
ALTER TABLE kernel.versions ALTER COLUMN number SET NOT NULL;
ALTER TABLE kernel.versions ADD CONSTRAINT one_number_per_version UNIQUE (tenant,definition,number);
