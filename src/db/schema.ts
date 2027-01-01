import { sql } from "drizzle-orm";
import { customType,
  boolean, foreignKey, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp, unique, uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const at = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => at("created_at").notNull().defaultNow();

export type SpotPlan = { x: number; y: number; w: number; h: number };

/* ---------- Condomínios e estrutura ---------- */

export const condominiums = pgTable("condominiums", {
  id: id(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  address: text("address").notNull().default(""),
  city: text("city").notNull().default(""),
  timezone: text("timezone").notNull().default("America/Sao_Paulo"),
  active: boolean("active").notNull().default(true),
  requiresApproval: boolean("requires_approval").notNull().default(false),
  allowCommunity: boolean("allow_community").notNull().default(true),
  requirePlate: boolean("require_plate").notNull().default(false),
  maxActiveReleases: integer("max_active_releases").notNull().default(5),
  maxDurationHours: integer("max_duration_hours").notNull().default(72),
  allowedFrom: text("allowed_from").notNull().default("00:00"),
  allowedTo: text("allowed_to").notNull().default("23:59"),
  rulesText: text("rules_text").notNull().default(""),
  rulesVersion: integer("rules_version").notNull().default(1),
  retentionDays: integer("retention_days").notNull().default(90),
  spotsPerApartment: smallint("spots_per_apartment").notNull().default(1),
  // Resumo da imagem em condominium_logos; vazio = usa o logo do sistema.
  logoVersion: text("logo_version"),
  createdAt: createdAt(),
});

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });
/** Separado de condominiums para a imagem só ser lida quando for servida. */
export const condominiumLogos = pgTable("condominium_logos", {
  condominiumId: uuid("condominium_id").primaryKey().references(() => condominiums.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
});

export const blocks = pgTable("blocks", {
  id: id(),
  condominiumId: uuid("condominium_id").notNull().references(() => condominiums.id),
  name: text("name").notNull(),
  createdAt: createdAt(),
}, (t) => [unique("blocks_name_uq").on(t.condominiumId, t.name), unique("blocks_tenant_uq").on(t.id, t.condominiumId)]);

export const apartments = pgTable("apartments", {
  id: id(),
  condominiumId: uuid("condominium_id").notNull(),
  blockId: uuid("block_id").notNull(),
  number: text("number").notNull(),
  // Escolha única da vaga pelo morador; preenchido, só a administração altera.
  spotChosenAt: at("spot_chosen_at"),
  // Quantas vagas o apartamento tinha direito quando escolheu: se a administração aumentar, o morador escolhe as que faltam.
  spotChosenCount: smallint("spot_chosen_count"),
  // Vazio = padrão do condomínio (spots_per_apartment).
  spotCount: smallint("spot_count"),
  createdAt: createdAt(),
}, (t) => [
  unique("apartments_number_uq").on(t.blockId, t.number),
  unique("apartments_tenant_uq").on(t.id, t.condominiumId),
  // FKs compostas: o banco impede vínculo entre condomínios diferentes.
  foreignKey({ columns: [t.blockId, t.condominiumId], foreignColumns: [blocks.id, blocks.condominiumId] }),
]);

/* ---------- Usuários, papéis e acesso ---------- */

export const users = pgTable("users", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  status: text("status", { enum: ["active", "suspended", "anonymized"] }).notNull().default("active"),
  emailNotifications: boolean("email_notifications").notNull().default(false),
  lastLoginAt: at("last_login_at"),
  createdAt: createdAt(),
});

export const roles = pgTable("roles", {
  id: id(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  isSystem: boolean("is_system").notNull().default(false),
});

export const rolePermissions = pgTable("role_permissions", {
  roleId: uuid("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
  permission: text("permission").notNull(),
}, (t) => [primaryKey({ columns: [t.roleId, t.permission] })]);

export const userRoles = pgTable("user_roles", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id),
  roleId: uuid("role_id").notNull().references(() => roles.id),
  // Nulo = papel global (somente superadministrador).
  condominiumId: uuid("condominium_id").references(() => condominiums.id),
  createdAt: createdAt(),
}, (t) => [unique("user_roles_uq").on(t.userId, t.roleId, t.condominiumId).nullsNotDistinct()]);

export const memberships = pgTable("memberships", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id),
  condominiumId: uuid("condominium_id").notNull(),
  apartmentId: uuid("apartment_id").notNull(),
  status: text("status", { enum: ["pending", "active", "rejected"] }).notNull().default("pending"),
  decidedBy: uuid("decided_by").references(() => users.id),
  decidedAt: at("decided_at"),
  createdAt: createdAt(),
}, (t) => [
  unique("memberships_uq").on(t.userId, t.apartmentId),
  index("memberships_condo_idx").on(t.condominiumId, t.status),
  foreignKey({ columns: [t.apartmentId, t.condominiumId], foreignColumns: [apartments.id, apartments.condominiumId] }),
]);

export const invites = pgTable("invites", {
  id: id(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  roleId: uuid("role_id").notNull().references(() => roles.id),
  condominiumId: uuid("condominium_id").references(() => condominiums.id),
  apartmentId: uuid("apartment_id").references(() => apartments.id),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: at("expires_at").notNull(),
  usedAt: at("used_at"),
  revokedAt: at("revoked_at"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
}, (t) => [index("invites_email_idx").on(t.email)]);

export const sessions = pgTable("sessions", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  trusted: boolean("trusted").notNull().default(false),
  device: text("device").notNull().default(""),
  lastSeenAt: at("last_seen_at").notNull().defaultNow(),
  expiresAt: at("expires_at").notNull(),
  revokedAt: at("revoked_at"),
  createdAt: createdAt(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export type ChallengePurpose = "signup" | "invite" | "reset" | "password" | "email" | "delete";
export const challenges = pgTable("challenges", {
  id: id(),
  email: text("email").notNull(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  purpose: text("purpose").$type<ChallengePurpose>().notNull(),
  // Nulo = desafio "isca": mesma tela, nenhum código válido (evita enumeração).
  codeHash: text("code_hash"),
  payload: jsonb("payload").$type<Record<string, string>>().notNull().default({}),
  attempts: smallint("attempts").notNull().default(0),
  expiresAt: at("expires_at").notNull(),
  consumedAt: at("consumed_at"),
  createdAt: createdAt(),
}, (t) => [index("challenges_email_idx").on(t.email, t.purpose)]);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: at("reset_at").notNull(),
});

/* ---------- Vagas, liberações e reservas ---------- */

export const spots = pgTable("spots", {
  id: id(),
  condominiumId: uuid("condominium_id").notNull().references(() => condominiums.id),
  blockId: uuid("block_id"),
  identifier: text("identifier").notNull(),
  location: text("location").notNull().default(""),
  // 0 = térreo; 1 = piso logo acima ("2º piso"); negativos = subsolos.
  floor: smallint("floor").notNull().default(0),
  apartmentId: uuid("apartment_id"),
  size: text("size", { enum: ["P", "M", "G"] }),
  kind: text("kind", { enum: ["resident", "visitor", "accessible"] }).notNull().default("resident"),
  active: boolean("active").notNull().default(true),
  responsibleUserId: uuid("responsible_user_id").references(() => users.id),
  notes: text("notes").notNull().default(""),
  plan: jsonb("plan").$type<SpotPlan>(),
  createdAt: createdAt(),
}, (t) => [
  unique("spots_identifier_uq").on(t.condominiumId, t.identifier),
  unique("spots_tenant_uq").on(t.id, t.condominiumId),
  index("spots_responsible_idx").on(t.responsibleUserId),
  index("spots_apartment_idx").on(t.apartmentId),
  foreignKey({ columns: [t.apartmentId, t.condominiumId], foreignColumns: [apartments.id, apartments.condominiumId] }),
  foreignKey({ columns: [t.blockId, t.condominiumId], foreignColumns: [blocks.id, blocks.condominiumId] }),
]);

export const spotClaims = pgTable("spot_claims", {
  id: id(),
  condominiumId: uuid("condominium_id").notNull(),
  spotId: uuid("spot_id").notNull(),
  userId: uuid("user_id").notNull().references(() => users.id),
  status: text("status", { enum: ["pending", "approved", "rejected"] }).notNull().default("pending"),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ columns: [t.spotId, t.condominiumId], foreignColumns: [spots.id, spots.condominiumId] }),
]);

export const releases = pgTable("releases", {
  id: id(),
  condominiumId: uuid("condominium_id").notNull(),
  spotId: uuid("spot_id").notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  startsAt: at("starts_at").notNull(),
  endsAt: at("ends_at").notNull(),
  visibility: text("visibility", { enum: ["link", "community"] }).notNull().default("link"),
  notes: text("notes").notNull().default(""),
  status: text("status", { enum: ["active", "cancelled"] }).notNull().default("active"),
  linkVersion: integer("link_version").notNull().default(1),
  tokenHash: text("token_hash").notNull().unique(),
  cancelledAt: at("cancelled_at"),
  createdAt: createdAt(),
}, (t) => [
  unique("releases_tenant_uq").on(t.id, t.spotId, t.condominiumId),
  index("releases_condo_idx").on(t.condominiumId, t.endsAt),
  index("releases_owner_idx").on(t.createdBy, t.endsAt),
  foreignKey({ columns: [t.spotId, t.condominiumId], foreignColumns: [spots.id, spots.condominiumId] }),
]);

const ratingState = (name: string) =>
  text(name, { enum: ["open", "later", "dismissed", "done"] }).notNull().default("open");

export const reservations = pgTable("reservations", {
  id: id(),
  condominiumId: uuid("condominium_id").notNull(),
  spotId: uuid("spot_id").notNull(),
  releaseId: uuid("release_id").notNull(),
  userId: uuid("user_id").references(() => users.id),
  guestName: text("guest_name").notNull(),
  // Contato e placa são cifrados (AES-256-GCM) antes de chegar ao banco.
  guestContact: text("guest_contact"),
  contactKind: text("contact_kind", { enum: ["email", "phone"] }).notNull(),
  plate: text("plate"),
  startsAt: at("starts_at").notNull(),
  endsAt: at("ends_at").notNull(),
  status: text("status", { enum: ["pending", "confirmed", "rejected", "cancelled", "completed"] }).notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  emailOptIn: boolean("email_opt_in").notNull().default(false),
  rulesVersion: integer("rules_version").notNull(),
  guestRating: ratingState("guest_rating"),
  ownerRating: ratingState("owner_rating"),
  completedAt: at("completed_at"),
  anonymizedAt: at("anonymized_at"),
  createdAt: createdAt(),
}, (t) => [
  index("reservations_condo_idx").on(t.condominiumId, t.startsAt),
  index("reservations_user_idx").on(t.userId),
  index("reservations_release_idx").on(t.releaseId),
  foreignKey({
    columns: [t.releaseId, t.spotId, t.condominiumId],
    foreignColumns: [releases.id, releases.spotId, releases.condominiumId],
  }),
]);

export const ratings = pgTable("ratings", {
  id: id(),
  reservationId: uuid("reservation_id").notNull().references(() => reservations.id),
  condominiumId: uuid("condominium_id").notNull().references(() => condominiums.id),
  rater: text("rater", { enum: ["guest", "owner"] }).notNull(),
  score: smallint("score").notNull(),
  comment: text("comment").notNull().default(""),
  hidden: boolean("hidden").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [unique("ratings_once_uq").on(t.reservationId, t.rater), index("ratings_condo_idx").on(t.condominiumId)]);

/* ---------- Notificações, LGPD e auditoria ---------- */

export const notifications = pgTable("notifications", {
  id: id(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  // Visitante sem conta: a notificação aparece na página da reserva.
  reservationId: uuid("reservation_id").references(() => reservations.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  href: text("href").notNull().default(""),
  dedupeKey: text("dedupe_key").notNull().unique(),
  emailState: text("email_state", { enum: ["none", "pending", "sent", "failed"] }).notNull().default("none"),
  emailAttempts: smallint("email_attempts").notNull().default(0),
  readAt: at("read_at"),
  createdAt: createdAt(),
}, (t) => [
  index("notifications_user_idx").on(t.userId, t.createdAt),
  index("notifications_reservation_idx").on(t.reservationId),
  index("notifications_outbox_idx").on(t.emailState).where(sql`email_state = 'pending'`),
]);

export const consents = pgTable("consents", {
  id: id(),
  userId: uuid("user_id").references(() => users.id),
  reservationId: uuid("reservation_id").references(() => reservations.id),
  kind: text("kind", { enum: ["terms", "privacy", "rules", "email"] }).notNull(),
  version: text("version").notNull(),
  granted: boolean("granted").notNull(),
  createdAt: createdAt(),
});

export const lgpdRequests = pgTable("lgpd_requests", {
  id: id(),
  protocol: text("protocol").notNull().unique(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  kind: text("kind").notNull(),
  message: text("message").notNull(),
  status: text("status", { enum: ["open", "in_progress", "closed"] }).notNull().default("open"),
  closedAt: at("closed_at"),
  createdAt: createdAt(),
});

export const onboarding = pgTable("onboarding", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  profile: text("profile").notNull(),
  completedAt: at("completed_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.profile] })]);

export const auditLogs = pgTable("audit_logs", {
  id: id(),
  actorId: uuid("actor_id").references(() => users.id),
  condominiumId: uuid("condominium_id").references(() => condominiums.id),
  action: text("action").notNull(),
  resource: text("resource").notNull(),
  resourceId: text("resource_id"),
  meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
}, (t) => [index("audit_created_idx").on(t.createdAt), index("audit_condo_idx").on(t.condominiumId, t.createdAt)]);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
