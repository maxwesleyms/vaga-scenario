import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { Pool } from "pg";
import { E2E_DB } from "../../playwright.config";

export default async function setup() {
  if (!E2E_DB.includes("e2e")) throw new Error("Recusado: o banco precisa conter 'e2e' no nome");
  const pool = new Pool({ connectionString: E2E_DB });
  await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public");
  await pool.end();
  execFileSync("npx", ["tsx", "scripts/migrate.ts"], { env: { ...process.env, DATABASE_URL: E2E_DB, DATABASE_URL_UNPOOLED: "" }, stdio: "inherit" });
  rmSync(".mail", { recursive: true, force: true });
}
