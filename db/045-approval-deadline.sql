-- A deadline outcome is recorded by the worker, separate from a person's decision.
CREATE TRIGGER approval_timeout_notice AFTER INSERT ON kernel.events FOR EACH ROW
 WHEN (NEW.event='approval.timed_out') EXECUTE FUNCTION kernel.withdrawal_notice();
CREATE TRIGGER approval_timeout_webhook AFTER INSERT ON kernel.events FOR EACH ROW
 WHEN (NEW.event='approval.timed_out') EXECUTE FUNCTION kernel.enqueue_webhook();
