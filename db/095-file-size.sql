-- The app takes files up to 10 MB (maxFileBytes in src/attachments.ts), but this table still had the first limit of 2 MB.
ALTER TABLE kernel.attachments DROP CONSTRAINT attachments_bytes_check,
 ADD CONSTRAINT attachments_bytes_check CHECK(octet_length(bytes) BETWEEN 1 AND 10485760);
