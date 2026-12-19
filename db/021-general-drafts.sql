ALTER TABLE kernel.intake_drafts ADD COLUMN request_type text CHECK(request_type IN ('general','asset','place'));
