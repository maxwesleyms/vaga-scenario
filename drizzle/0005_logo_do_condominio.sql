CREATE TABLE "condominium_logos" (
	"condominium_id" uuid PRIMARY KEY NOT NULL,
	"mime" text NOT NULL,
	"data" "bytea" NOT NULL
);
--> statement-breakpoint
ALTER TABLE "condominiums" ADD COLUMN "logo_version" text;--> statement-breakpoint
ALTER TABLE "condominium_logos" ADD CONSTRAINT "condominium_logos_condominium_id_condominiums_id_fk" FOREIGN KEY ("condominium_id") REFERENCES "public"."condominiums"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "condominium_logos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "condominium_logos" ADD CONSTRAINT "condominium_logos_size" CHECK (octet_length("data") BETWEEN 1 AND 307200);