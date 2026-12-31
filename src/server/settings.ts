import type { Conn } from "@/db";
import { settings } from "@/db/schema";

export const SETTING_DEFAULTS = {
  signup_open: "true",
  controller_name: "",
  privacy_email: "",
  audit_retention_days: "365",
};
export type SettingKey = keyof typeof SETTING_DEFAULTS;

export async function getSettings(db: Conn): Promise<Record<SettingKey, string>> {
  const rows = await db.select().from(settings);
  return { ...SETTING_DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
}

export async function setSetting(db: Conn, key: SettingKey, value: string) {
  await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}
