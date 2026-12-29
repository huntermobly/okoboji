import { eq } from "drizzle-orm";
import { adminActivityLogs, storeSettings } from "../drizzle/schema";
import {
  DEFAULT_STORE_SETTINGS,
  toPublicStoreSettings,
  type PublicStoreSettings,
  type StoreSettingsConfig,
} from "../shared/settings";
import { getDb } from "./db";

type SettingsSection = keyof StoreSettingsConfig;

const SECTIONS: SettingsSection[] = [
  "general",
  "contact",
  "commerce",
  "inventory",
  "seo",
  "features",
];

let cachedSettings: StoreSettingsConfig | null = null;
let cacheLoadedAt = 0;
const CACHE_TTL_MS = 30_000;

export function invalidateSettingsCache() {
  cachedSettings = null;
  cacheLoadedAt = 0;
}

function mergeSection<K extends SettingsSection>(
  section: K,
  stored: Record<string, unknown> | undefined
): StoreSettingsConfig[K] {
  return {
    ...DEFAULT_STORE_SETTINGS[section],
    ...(stored ?? {}),
  } as StoreSettingsConfig[K];
}

export async function getStoreSettings(forceRefresh = false): Promise<StoreSettingsConfig> {
  if (!forceRefresh && cachedSettings && Date.now() - cacheLoadedAt < CACHE_TTL_MS) {
    return cachedSettings;
  }

  const db = await getDb();
  if (!db) {
    return structuredClone(DEFAULT_STORE_SETTINGS);
  }

  try {
    const rows = await db.select().from(storeSettings);
    const byKey = new Map<string, Record<string, unknown>>();
    for (const r of rows) {
      if (r.valueJson && typeof r.valueJson === "object") {
        byKey.set(r.settingKey, r.valueJson);
      }
    }

    const merged: StoreSettingsConfig = {
      general: mergeSection("general", byKey.get("general")),
      contact: mergeSection("contact", byKey.get("contact")),
      commerce: mergeSection("commerce", byKey.get("commerce")),
      inventory: mergeSection("inventory", byKey.get("inventory")),
      seo: mergeSection("seo", byKey.get("seo")),
      features: mergeSection("features", byKey.get("features")),
    };

    cachedSettings = merged;
    cacheLoadedAt = Date.now();
    return merged;
  } catch (err) {
    console.warn("[Settings] Falling back to defaults:", err);
    return structuredClone(DEFAULT_STORE_SETTINGS);
  }
}

export async function getPublicStoreSettings(): Promise<PublicStoreSettings> {
  const full = await getStoreSettings();
  return toPublicStoreSettings(full);
}

export async function updateStoreSettingsSection<K extends SettingsSection>(
  section: K,
  patch: Partial<StoreSettingsConfig[K]>,
  actor: { id?: number | null; name?: string | null }
): Promise<StoreSettingsConfig> {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const current = await getStoreSettings(true);
  const nextSection = {
    ...current[section],
    ...patch,
  };

  await db
    .insert(storeSettings)
    .values({
      settingKey: section,
      category: section,
      valueJson: nextSection as unknown as Record<string, unknown>,
      updatedBy: actor.name ?? "Admin",
    })
    .onDuplicateKeyUpdate({
      set: {
        valueJson: nextSection as unknown as Record<string, unknown>,
        updatedBy: actor.name ?? "Admin",
      },
    });

  await db.insert(adminActivityLogs).values({
    entityType: "settings",
    entityId: section,
    action: "settings.update",
    summary: `Updated ${section} store settings`,
    detailsJson: { section, changedKeys: Object.keys(patch) },
    actorUserId: actor.id ?? null,
    actorName: actor.name ?? "Admin",
  });

  invalidateSettingsCache();
  return getStoreSettings(true);
}

export async function resetStoreSettingsSection(
  section: SettingsSection | "all",
  actor: { id?: number | null; name?: string | null }
): Promise<StoreSettingsConfig> {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const targets = section === "all" ? SECTIONS : [section];
  for (const key of targets) {
    await db.delete(storeSettings).where(eq(storeSettings.settingKey, key));
  }

  await db.insert(adminActivityLogs).values({
    entityType: "settings",
    entityId: section,
    action: "settings.reset",
    summary: `Reset ${section} store settings to defaults`,
    detailsJson: { targets },
    actorUserId: actor.id ?? null,
    actorName: actor.name ?? "Admin",
  });

  invalidateSettingsCache();
  return getStoreSettings(true);
}
