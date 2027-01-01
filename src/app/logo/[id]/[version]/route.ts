import { db } from "@/db";
import { findLogo } from "@/server/condo-logo";

/** Público de propósito: o visitante vê o logo no convite, sem conta. */
export async function GET(_: Request, { params }: RouteContext<"/logo/[id]/[version]">) {
  const { id, version } = await params;
  const logo = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) && /^[0-9a-f]{16}$/.test(version) ? await findLogo(db, id, version) : null;
  if (!logo) return new Response("Logo não encontrado", { status: 404 });
  return new Response(new Uint8Array(logo.data), { headers: { "content-type": logo.mime, "cache-control": "public, max-age=31536000, immutable" } });
}
