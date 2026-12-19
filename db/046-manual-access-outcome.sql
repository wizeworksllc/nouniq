CREATE TRIGGER access_unavailable_notice AFTER INSERT ON kernel.events FOR EACH ROW
 WHEN (NEW.event='provisioning.unavailable') EXECUTE FUNCTION kernel.withdrawal_notice();
CREATE TRIGGER access_unavailable_webhook AFTER INSERT ON kernel.events FOR EACH ROW
 WHEN (NEW.event='provisioning.unavailable') EXECUTE FUNCTION kernel.enqueue_webhook();
