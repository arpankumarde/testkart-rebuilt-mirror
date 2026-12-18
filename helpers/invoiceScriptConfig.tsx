const SCRIPT_RANGES: Record<string, [number, number]> = {
  devanagari: [0x0900, 0x097f],
  bengali:    [0x0980, 0x09ff],
  gurmukhi:  [0x0a00, 0x0a7f],
  gujarati:  [0x0a80, 0x0aff],
  oriya:     [0x0b00, 0x0b7f],
  tamil:     [0x0b80, 0x0bff],
  telugu:    [0x0c00, 0x0c7f],
  kannada:   [0x0c80, 0x0cff],
  malayalam: [0x0d00, 0x0d7f],
};

export function detectScripts(text: string): Set<string> {
  const detected = new Set<string>();
  for (const char of text) {
    const cp = char.codePointAt(0);
    if (cp === undefined) continue;
    for (const [script, [start, end]] of Object.entries(SCRIPT_RANGES)) {
      if (cp >= start && cp <= end) {
        detected.add(script);
      }
    }
  }
  return detected;
}

// ── Font config ────────────────────────────────────────────────────────────────

// IMPORTANT: These are FULL TTF files sourced from the Google Fonts GitHub repository
// (via cdn.jsdelivr.net/gh/google/fonts@main/ofl/...), NOT fontsource unicode-range subsets.
// Full TTFs include Latin characters, digits, punctuation, AND the Indian script glyphs all
// in a single file, which is essential for correct mixed-language rendering.
// Exception: Oriya (Odia) — no full static TTF is available in the Google Fonts repo,
// so it continues to use the fontsource unicode-range subset as a best-effort fallback.
export const SCRIPT_FONT_CONFIG: Record<string, { fontName: string; regularUrl: string; boldUrl: string }> = {
  devanagari: {
    fontName: "Mukta",
    regularUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/mukta/Mukta-Regular.ttf",
    boldUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/mukta/Mukta-Bold.ttf",
  },
  gujarati: {
    fontName: "MuktaVaani",
    regularUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/muktavaani/MuktaVaani-Regular.ttf",
    boldUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/muktavaani/MuktaVaani-Bold.ttf",
  },
  bengali: {
    fontName: "HindSiliguri",
    regularUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/hindsiliguri/HindSiliguri-Regular.ttf",
    boldUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/hindsiliguri/HindSiliguri-Bold.ttf",
  },
  gurmukhi: {
    fontName: "MuktaMahee",
    regularUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/muktamahee/MuktaMahee-Regular.ttf",
    boldUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/muktamahee/MuktaMahee-Bold.ttf",
  },
  tamil: {
    fontName: "MuktaMalar",
    regularUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/muktamalar/MuktaMalar-Regular.ttf",
    boldUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/muktamalar/MuktaMalar-Bold.ttf",
  },
  telugu: {
    fontName: "HindGuntur",
    regularUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/hindguntur/HindGuntur-Regular.ttf",
    boldUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/hindguntur/HindGuntur-Bold.ttf",
  },
  kannada: {
    fontName: "HindMysuru",
    regularUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/hindmysuru/HindMysuru-Regular.ttf",
    boldUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/hindmysuru/HindMysuru-Bold.ttf",
  },
  malayalam: {
    fontName: "HindKochi",
    regularUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/hindkochi/HindKochi-Regular.ttf",
    boldUrl: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/hindkochi/HindKochi-Bold.ttf",
  },
  oriya: {
    fontName: "NotoSansOriya",
    regularUrl: "https://cdn.jsdelivr.net/fontsource/fonts/noto-sans-oriya@latest/oriya-400-normal.ttf",
    boldUrl: "https://cdn.jsdelivr.net/fontsource/fonts/noto-sans-oriya@latest/oriya-700-normal.ttf",
  },
};