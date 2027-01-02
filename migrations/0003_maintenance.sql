CREATE TABLE maintenance_state (key TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
CREATE TRIGGER verify_proof_once BEFORE UPDATE OF payment_id ON payment_proofs
WHEN NEW.payment_id IS NOT NULL AND (OLD.payment_id IS NOT NULL OR OLD.status<>'pending')
BEGIN SELECT RAISE(ABORT,'proof already reviewed'); END;
