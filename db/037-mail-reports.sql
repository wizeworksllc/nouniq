CREATE TABLE kernel.mail_reports(
  tenant uuid NOT NULL,source text NOT NULL,event_key text NOT NULL,mail uuid NOT NULL,
  status text NOT NULL CHECK(status IN ('delivered','delayed','bounced')),
  code text NOT NULL CHECK(code ~ '^[245][.][0-9]{1,3}[.][0-9]{1,3}$'),received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant,source,event_key),FOREIGN KEY(tenant,mail) REFERENCES kernel.mail(tenant,id)
);
CREATE INDEX mail_reports_by_message ON kernel.mail_reports(tenant,mail);
ALTER TABLE kernel.mail_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.mail_reports FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.mail_reports USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.mail_reports TO nouniq_app;
