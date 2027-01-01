import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import * as schema from "../src/db/schema";
import { ensureSystemRoles } from "../src/server/roles";

async function main() {
  const deploy = process.argv.includes("--deploy");
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (deploy && process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production")
    return console.log("migrate: ignorado fora de produção");
  if (!url) {
    if (deploy) return console.warn("migrate: DATABASE_URL ausente; configure o banco e refaça o deploy");
    throw new Error("DATABASE_URL não configurada");
  }
  const pool = new Pool({ connectionString: url, max: 1 });
  // Contagens de rotinas únicas (RAISE NOTICE) aparecem no log do deploy; nunca dados pessoais.
  pool.on("connect", (c) => c.on("notice", (n) => { if (n.message?.startsWith("vagas:")) console.log(n.message); }));
  const db = drizzle(pool, { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  await ensureSystemRoles(db);
  await pool.end();
  console.log("migrate: banco atualizado");
}
main().catch((e) => { console.error(e); process.exit(1); });
