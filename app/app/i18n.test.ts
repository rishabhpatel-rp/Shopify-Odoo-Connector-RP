import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { t, resolveLocale, SUPPORTED_LOCALES, messageKeys, localeCatalogs } from "./i18n";

function loadLocale(loc: string): Record<string, string> {
  return JSON.parse(readFileSync(fileURLToPath(new URL(`./locales/${loc}.json`, import.meta.url)), "utf8")) as Record<string, string>;
}

describe("Wave E8 i18n en/es/de/fr", () => {
  it("supports en, es, de, fr; default en", () => {
    expect([...SUPPORTED_LOCALES].sort()).toEqual(["de", "en", "es", "fr"]);
    expect(t("nav.dashboard", "es")).not.toBe(""); // sanity
  });

  it("translates known keys per locale", () => {
    expect(t("common.save", "en")).toBe("Save");
    expect(t("common.save", "es")).toBe("Guardar");
    expect(t("common.save", "de")).toBe("Speichern");
    expect(t("common.save", "fr")).toBe("Enregistrer");
  });

  it("falls back to English then key", () => {
    expect(t("nonexistent.key", "es")).toBe("nonexistent.key");
  });

  it("all locales define identical key sets", () => {
    const keys = messageKeys();
    for (const loc of SUPPORTED_LOCALES) {
      expect(Object.keys(localeCatalogs()[loc]).sort()).toEqual(keys);
      expect(Object.keys(loadLocale(loc)).sort()).toEqual(keys);
    }
  });

  it("resolveLocale: query > accept-language > shopLocale > en", () => {
    expect(resolveLocale({ request: { url: "http://x/app?locale=fr", headers: { get: () => "de" } } })).toBe("fr");
    expect(resolveLocale({ request: { url: "http://x/app", headers: { get: () => "es-ES,es;q=0.9" } } })).toBe("es");
    expect(resolveLocale({ shopLocale: "de" })).toBe("de");
    expect(resolveLocale({})).toBe("en");
    expect(resolveLocale({ request: { url: "http://x/app?locale=xx", headers: { get: () => null } } })).toBe("en");
  });
});
