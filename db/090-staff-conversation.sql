-- A team lead takes part in the conversation of a customer question, and messages can hold formatted words with pictures.
-- The pictures are files of the same request. The message holds only their ids.
ALTER TABLE kernel.request_updates DROP CONSTRAINT request_updates_role_check;
ALTER TABLE kernel.request_updates ADD CONSTRAINT request_updates_role_check CHECK(role IN ('initiator','provider','manager'));
ALTER TABLE kernel.request_updates DROP CONSTRAINT request_updates_body_check;
ALTER TABLE kernel.request_updates ADD CONSTRAINT request_updates_body_check CHECK(length(btrim(body)) BETWEEN 1 AND 20000);
