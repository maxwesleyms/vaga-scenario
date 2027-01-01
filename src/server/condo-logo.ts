import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { cache } from "react";
import { type Conn, db, type Tx } from "@/db";
import { condominiumLogos, condominiums, memberships } from "@/db/schema";
import { type Brand, brandOf, LOGO_MAX_BYTES } from "@/lib/brand";
import { type Access, canAnywhere, scope } from "./access";
import { DomainError } from "./errors";

export type LogoFile = { mime: string; data: Buffer };

/** Formato pelo conteúdo, nunca pelo nome ou tipo declarado. SVG fica de fora: pode carregar script. */
function sniff(b: Buffer) {
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/** undefined = nenhum arquivo enviado. */
export async function readLogo(value: FormDataEntryValue | null): Promise<LogoFile | undefined> {
  if (!(value instanceof File) || !value.size) return undefined;
  const fail = (m: string) => new DomainError("Confira o logo enviado.", { logo: m });
  if (value.size > LOGO_MAX_BYTES) throw fail("A imagem precisa ter até 300 KB");
  const data = Buffer.from(await value.arrayBuffer()), mime = sniff(data);
  if (!mime) throw fail("Use uma imagem PNG, JPG ou WebP");
  return { mime, data };
}

/** A permissão já foi conferida por saveCondominium. */
export async function storeLogo(tx: Tx, condominiumId: string, logo: LogoFile | null) {
  if (!logo) await tx.delete(condominiumLogos).where(eq(condominiumLogos.condominiumId, condominiumId));
  else await tx.insert(condominiumLogos).values({ condominiumId, ...logo }).onConflictDoUpdate({ target: condominiumLogos.condominiumId, set: logo });
  const logoVersion = logo && createHash("sha256").update(logo.data).digest("hex").slice(0, 16);
  await tx.update(condominiums).set({ logoVersion }).where(eq(condominiums.id, condominiumId));
  return logoVersion;
}

export async function findLogo(conn: Conn, id: string, version: string) {
  const [row] = await conn.select({ mime: condominiumLogos.mime, data: condominiumLogos.data }).from(condominiumLogos)
    .innerJoin(condominiums, eq(condominiums.id, condominiumLogos.condominiumId)).where(and(eq(condominiums.id, id), eq(condominiums.logoVersion, version)));
  return row ?? null;
}

const fields = { id: condominiums.id, name: condominiums.name, logoVersion: condominiums.logoVersion };
const only = <T>(list: T[]) => (list.length === 1 ? list[0] : undefined);

/** Administração: o logo só substitui o do sistema quando a pessoa cuida de um único condomínio. */
export const adminBrand = cache(async (a: Access): Promise<Brand | null> => brandOf(only(
  await db.select(fields).from(condominiums).where(scope(a, "admin.acessar", condominiums.id)).limit(2))));

/** Morador: o do seu condomínio. Quem participa de mais de um vê o do sistema, para não confundir. */
export const residentBrand = cache(async (a: Access): Promise<Brand | null> => {
  const mine = await db.selectDistinct(fields).from(memberships)
    .innerJoin(condominiums, eq(condominiums.id, memberships.condominiumId)).where(and(eq(memberships.userId, a.user.id), eq(memberships.status, "active")));
  if (!mine.length && canAnywhere(a, "admin.acessar")) return adminBrand(a);
  return brandOf(only(mine));
});
