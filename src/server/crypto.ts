import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";

const keys = new Map<string, Buffer>();
/** Uma chave por finalidade, derivada do segredo mestre. */
function key(purpose: string) {
  const secret = process.env.APP_SECRET;
  if (!secret || secret.length < 32) throw new Error("APP_SECRET ausente ou com menos de 32 caracteres");
  let k = keys.get(purpose);
  if (!k) {
    // Sal fixo: não renomear. Mudá-lo invalida sessões, links, convites e contatos cifrados.
    k = Buffer.from(hkdfSync("sha256", secret, "vagas-cenario", purpose, 32));
    keys.set(purpose, k);
  }
  return k;
}

export const randomToken = () => randomBytes(32).toString("base64url");
export const randomCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const mac = (purpose: string, value: string) => createHmac("sha256", key(purpose)).update(value).digest("base64url");
/** Hash persistido de tokens e códigos: inútil sem o segredo da aplicação. */
export const hashToken = (token: string) => mac("token-hash", token);
export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Tokens de link são derivados: o dono pode recompartilhar sem que o banco guarde o token. */
export const releaseToken = (id: string, version: number) => mac("release-link", `${id}:${version}`);
/** Link só do trajeto: assinado a partir da reserva e sem nenhum poder sobre ela. */
export const routeToken = (id: string) => id.replaceAll("-", "") + mac("route-link", id);
export function readRouteToken(token: string) {
  const m = /^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})/.exec(token), id = m?.slice(1).join("-");
  return id && safeEqual(token, routeToken(id)) ? id : null;
}
export const reservationToken = (id: string) => mac("reservation-link", id);

export function encrypt(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key("pii"), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1.${Buffer.concat([iv, c.getAuthTag(), data]).toString("base64url")}`;
}
export function decrypt(value: string | null) {
  if (!value?.startsWith("v1.")) return null;
  try {
    const raw = Buffer.from(value.slice(3), "base64url");
    const d = createDecipheriv("aes-256-gcm", key("pii"), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return d.update(raw.subarray(28), undefined, "utf8") + d.final("utf8");
  } catch {
    return null;
  }
}

// Argon2id (padrão da biblioteca) com os parâmetros mínimos recomendados pela OWASP.
const ARGON = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };
export const hashPassword = (p: string) => hash(p, ARGON);
let decoy: Promise<string> | undefined;
/** Sem usuário, ainda gasta o mesmo tempo: não revela se o e-mail existe. */
export async function checkPassword(stored: string | undefined, password: string) {
  decoy ??= hashPassword(randomToken());
  const ok = await verify(stored ?? (await decoy), password).catch(() => false);
  return Boolean(stored) && ok;
}
