ALTER TABLE kernel.withdrawals ADD COLUMN false_alarm boolean NOT NULL DEFAULT false;
CREATE INDEX false_alarm_history ON kernel.withdrawals(tenant,run,requested_at DESC) WHERE false_alarm;
