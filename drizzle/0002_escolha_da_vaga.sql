ALTER TABLE "apartments" ADD COLUMN "spot_chosen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "spots" ADD COLUMN "floor" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "spots" ADD COLUMN "apartment_id" uuid;--> statement-breakpoint
ALTER TABLE "spots" ADD CONSTRAINT "spots_apartment_id_condominium_id_apartments_id_condominium_id_fk" FOREIGN KEY ("apartment_id","condominium_id") REFERENCES "public"."apartments"("id","condominium_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "spots_apartment_idx" ON "spots" USING btree ("apartment_id");--> statement-breakpoint
-- Vínculos anteriores: liga a vaga ao apartamento quando o responsável tem uma única unidade autorizada.
UPDATE spots s SET apartment_id = m.apartment_id
  FROM (SELECT user_id, condominium_id, (array_agg(apartment_id))[1] AS apartment_id FROM memberships WHERE status = 'active'
        GROUP BY user_id, condominium_id HAVING count(*) = 1) m
  WHERE s.responsible_user_id = m.user_id AND s.condominium_id = m.condominium_id AND s.apartment_id IS NULL;
