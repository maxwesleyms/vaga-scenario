ALTER TABLE "apartments" ADD COLUMN "spot_chosen_count" smallint;--> statement-breakpoint
ALTER TABLE "apartments" ADD COLUMN "spot_count" smallint;--> statement-breakpoint
ALTER TABLE "condominiums" ADD COLUMN "spots_per_apartment" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "condominiums" ADD CONSTRAINT "condominiums_spots_ck" CHECK (spots_per_apartment BETWEEN 1 AND 10);--> statement-breakpoint
ALTER TABLE "apartments" ADD CONSTRAINT "apartments_spots_ck" CHECK (spot_count BETWEEN 0 AND 10);--> statement-breakpoint
-- Quem já escolheu, escolheu uma vaga.
UPDATE apartments SET spot_chosen_count = 1 WHERE spot_chosen_at IS NOT NULL;
