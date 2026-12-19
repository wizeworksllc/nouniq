ALTER TABLE kernel.withdrawals ADD COLUMN recovery boolean NOT NULL DEFAULT false;
ALTER TABLE kernel.runs ADD COLUMN previous_request uuid,
 ADD FOREIGN KEY(tenant,previous_request) REFERENCES kernel.runs;
CREATE INDEX related_requests ON kernel.runs(tenant,previous_request) WHERE previous_request IS NOT NULL;
GRANT UPDATE(previous_request) ON kernel.runs TO nouniq_app;
