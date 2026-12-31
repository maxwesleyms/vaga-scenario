import { sql } from "drizzle-orm";
import { db } from "@/db";
import { mailConfigured } from "@/server/email";

export async function GET() {
  let banco = false;
  try { await db.execute(sql`select 1 from users limit 1`); banco = true; } catch { /* indisponível ou sem migração */ }
  return Response.json({ banco, email: mailConfigured() }, { status: banco ? 200 : 503 });
}
