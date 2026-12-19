ALTER TABLE kernel.withdrawals
 ADD COLUMN recovery_run uuid,
 ADD COLUMN recovery_node text,
 ADD FOREIGN KEY (tenant,recovery_run) REFERENCES kernel.runs(tenant,run),
 ADD CHECK ((recovery_run IS NULL AND recovery_node IS NULL) OR
            (recovery AND recovery_run IS NOT NULL AND recovery_node IS NOT NULL));
