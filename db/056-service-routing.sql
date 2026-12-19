ALTER TABLE kernel.service_directory ADD COLUMN responsible text;
GRANT UPDATE(responsible) ON kernel.service_directory TO nouniq_app;
ALTER TABLE kernel.support_tickets ADD COLUMN team uuid,
 ADD FOREIGN KEY(tenant,team) REFERENCES kernel.teams,
 ADD CHECK(team IS NULL OR provider IS NULL);
