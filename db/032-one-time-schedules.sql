ALTER TABLE kernel.schedules ALTER COLUMN minutes DROP NOT NULL;
ALTER TABLE kernel.schedules DROP CONSTRAINT schedules_state_check;
ALTER TABLE kernel.schedules ADD CONSTRAINT schedules_state_check CHECK(state IN ('active','paused','blocked','finished'));
ALTER TABLE kernel.schedules ADD CONSTRAINT schedule_finished_once CHECK(state<>'finished' OR minutes IS NULL AND last_run IS NOT NULL);
