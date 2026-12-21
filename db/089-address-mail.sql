-- ADR-031: the admins of a workspace get an email when its own address is live or stuck.
-- Such an email has no request, so it uses the same queue, leases and retries with run NULL.
ALTER TABLE kernel.mail ALTER COLUMN run DROP NOT NULL;
ALTER TABLE kernel.mail ADD CONSTRAINT mail_run_or_address
  CHECK (run IS NOT NULL OR event IN ('portal.address_live','portal.address_stuck'));
