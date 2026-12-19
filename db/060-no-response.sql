ALTER TABLE kernel.withdrawals ADD COLUMN unanswered uuid;
CREATE INDEX pending_no_response ON kernel.withdrawals(tenant,run,unanswered) WHERE unanswered IS NOT NULL AND state='pending';
