/** Wave E8 i18n (en/es/de/fr). Default en; keys stable. Admin strings extracted to locale JSON. */
import en from "./locales/en.json" with { type: "json" };
import es from "./locales/es.json" with { type: "json" };
import de from "./locales/de.json" with { type: "json" };
import fr from "./locales/fr.json" with { type: "json" };

export const SUPPORTED_LOCALES = ["en", "es", "de", "fr"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
const CATALOGS: Record<Locale, Record<string, string>> = { en, es, de, fr };

/** Translate a stable key; fall back to English, then to the key itself. */
export function t(key: string, locale: Locale = DEFAULT_LOCALE): string {
  return CATALOGS[locale]?.[key] ?? CATALOGS.en[key] ?? key;
}

/** Keys defined in English (source of truth); every locale must define the same set. */
export function messageKeys(): string[] {
  return Object.keys(en).sort();
}

/** All locales share identical key sets (verified in tests). */
export function localeCatalogs(): Record<Locale, Record<string, string>> {
  return CATALOGS;
}

/** Resolve a supported locale from `?locale=`, `Accept-Language`, or `shopLocale`. Default `en`. */
export function resolveLocale(input: { request?: { url?: string; headers?: { get(name: string): string | null } }; shopLocale?: string | null } = {}): Locale {
  const pick = (raw: string | null | undefined): Locale | null => {
    if (!raw) return null;
    const tag = raw.trim().toLowerCase().split(/[-_]/)[0];
    return (SUPPORTED_LOCALES as readonly string[]).includes(tag) ? (tag as Locale) : null;
  };
  // explicit query param wins
  let fromQuery: string | null = null;
  if (input.request?.url) {
    try { fromQuery = new URL(input.request.url).searchParams.get("locale"); } catch { fromQuery = null; }
  }
  return (
    pick(fromQuery) ??
    pick(input.request?.headers?.get("accept-language")?.split(",")[0]) ??
    pick(input.shopLocale) ??
    DEFAULT_LOCALE
  );
}
