CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint

-- Períodos coerentes
ALTER TABLE releases ADD CONSTRAINT releases_period_ck CHECK (ends_at > starts_at);--> statement-breakpoint
ALTER TABLE reservations ADD CONSTRAINT reservations_period_ck CHECK (ends_at > starts_at);--> statement-breakpoint
ALTER TABLE ratings ADD CONSTRAINT ratings_score_ck CHECK (score BETWEEN 1 AND 5);--> statement-breakpoint
ALTER TABLE notifications ADD CONSTRAINT notifications_target_ck CHECK (num_nonnulls(user_id, reservation_id) >= 1);--> statement-breakpoint

-- Garantia final contra conflito: nem duas requisições simultâneas conseguem
-- criar liberações ou reservas sobrepostas para a mesma vaga.
ALTER TABLE releases ADD CONSTRAINT releases_no_overlap
  EXCLUDE USING gist (spot_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status = 'active');--> statement-breakpoint
ALTER TABLE reservations ADD CONSTRAINT reservations_no_overlap
  EXCLUDE USING gist (spot_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status IN ('pending', 'confirmed'));--> statement-breakpoint

CREATE UNIQUE INDEX spot_claims_pending_uq ON spot_claims (spot_id, user_id) WHERE status = 'pending';--> statement-breakpoint

-- Auditoria somente-inclusão. O expurgo por retenção exige sinalização explícita na transação.
CREATE FUNCTION audit_logs_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('app.audit_purge', true) = 'on' THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'audit_logs é somente inclusão';
END $$;--> statement-breakpoint
CREATE TRIGGER audit_logs_immutable BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_guard();--> statement-breakpoint

-- RLS sem políticas: em provedores com API pública sobre o banco (ex.: Supabase),
-- as chaves anon/authenticated não leem nada. A aplicação conecta como dona das tabelas.
DO $$ DECLARE t record; BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
