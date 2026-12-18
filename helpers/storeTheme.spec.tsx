import { DEFAULT_STORE_THEME, savedStoreTheme, storeThemeSchema } from "./storeTheme";

describe("savedStoreTheme", () => {
  it("reads the saved theme and ignores other branding", () => {
    expect(savedStoreTheme({ theme: "classic", banners: [1] })).toBe("classic");
    expect(savedStoreTheme({ theme: "playful" })).toBe("playful");
  });

  it("falls back to the default when none was picked or it is not known", () => {
    for (const branding of [null, undefined, {}, { theme: null }, { theme: "neon" }, "classic"]) {
      expect(savedStoreTheme(branding)).toBe(DEFAULT_STORE_THEME);
    }
  });
});

describe("storeThemeSchema", () => {
  it("accepts only the themes TeachApp has", () => {
    expect(storeThemeSchema.safeParse({ theme: "classic" }).success).toBe(true);
    expect(storeThemeSchema.safeParse({ theme: "neon" }).success).toBe(false);
    expect(storeThemeSchema.safeParse({}).success).toBe(false);
  });
});