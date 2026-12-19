ALTER TABLE kernel.runs ADD COLUMN answers jsonb NOT NULL DEFAULT '[]'::jsonb
  CHECK (jsonb_typeof(answers) = 'array');
