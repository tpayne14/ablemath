import { beforeEach, describe, expect, it } from "vitest";
import {
  BUTTON_SIZES,
  DEFAULT_SETTINGS,
  FONTS,
  migrateSettings,
  rememberedTextSize,
  rememberTextSize,
  useSettings,
} from "./settings";

describe("settings", () => {
  it("offers three button sizes, compact by default", () => {
    expect(BUTTON_SIZES.map((s) => s.value)).toEqual(["compact", "accessible", "largest"]);
    expect(DEFAULT_SETTINGS.buttonSize).toBe("compact");
  });

  it("turns version 2's Larger buttons into Compact, which the Standard size became", () => {
    expect(migrateSettings({ largeTargets: true, theme: "dark" }, 2)).toEqual({
      theme: "dark",
      buttonSize: "compact",
    });
    expect(migrateSettings({ largeTargets: false, theme: "dark" }, 2)).toEqual({ theme: "dark" });
  });

  it("still moves version 1's Normal mic sensitivity up to Highest", () => {
    expect(migrateSettings({ micSensitivity: "normal", largeTargets: true }, 1)).toEqual({
      micSensitivity: "highest",
      buttonSize: "compact",
    });
    expect(migrateSettings({ micSensitivity: "normal" }, 2)).toEqual({ micSensitivity: "normal" });
  });

  it("maps version 8's button sizes onto Compact, Accessible sizes and Largest", () => {
    for (const [old, now] of [
      ["compact", "compact"],
      ["standard", "compact"],
      ["large", "accessible"],
      ["largest", "largest"],
    ])
      expect(migrateSettings({ buttonSize: old }, 8)).toEqual({ buttonSize: now });
    expect(migrateSettings({ theme: "dark" }, 8)).toEqual({ theme: "dark" });
    expect(migrateSettings({ buttonSize: "accessible" }, 9)).toEqual({ buttonSize: "accessible" });
  });

  it("makes Lexend the font, for new settings and for those saved with the old default", () => {
    expect(DEFAULT_SETTINGS.font).toBe("lexend");
    expect(FONTS.map((f) => f.value)).toEqual(["lexend", "hyperlegible", "opendyslexic", "system"]);
    const moved = migrateSettings(
      {
        font: "hyperlegible",
        profiles: [
          { id: "a", name: "A", values: { font: "hyperlegible", textScale: 1.5 } },
          { id: "b", name: "B", values: { font: "opendyslexic" } },
        ],
        noProfileSettings: { font: "hyperlegible" } as never,
      },
      25,
    );
    expect(moved.font).toBe("lexend");
    expect(moved.profiles!.map((p) => p.values.font)).toEqual(["lexend", "opendyslexic"]);
    expect(moved.profiles![0]!.values.textScale).toBe(1.5);
    expect(moved.noProfileSettings!.font).toBe("lexend");
  });

  it("keeps a font that was chosen, and drops one that doesn't exist", () => {
    expect(migrateSettings({ font: "opendyslexic" }, 25).font).toBe("opendyslexic");
    expect(migrateSettings({ font: "system" }, 25).font).toBe("system");
    // Chosen since Lexend became the default.
    expect(migrateSettings({ font: "hyperlegible" }, 26).font).toBe("hyperlegible");
    expect(migrateSettings({ font: "comic" as never }, 26)).not.toHaveProperty("font");
  });

  it("leaves current settings alone", () => {
    expect(migrateSettings({ buttonSize: "largest" }, 9)).toEqual({ buttonSize: "largest" });
    expect(migrateSettings(undefined, 3)).toEqual({});
  });
});

describe("the board setting, gone with Excalidraw (1.8)", () => {
  it("is dropped from settings saved before version 5", () => {
    expect(migrateSettings({ theme: "dark", canvas: "excalidraw" }, 4)).toEqual({ theme: "dark" });
    expect(DEFAULT_SETTINGS).not.toHaveProperty("canvas");
  });
});

describe("remembered text sizes", () => {
  beforeEach(() => useSettings.setState({ textSizes: {} }));

  it("start empty, so a new object keeps its own default", () => {
    expect(DEFAULT_SETTINGS.textSizes).toEqual({});
    expect(rememberedTextSize("geometry", 18)).toBe(18);
  });

  it("are kept per kind of object, and read back for the next new one of that kind only", () => {
    rememberTextSize("geometry", 24);
    rememberTextSize("text", 40);
    expect(rememberedTextSize("geometry", 18)).toBe(24);
    expect(rememberedTextSize("text", 28)).toBe(40);
    expect(rememberedTextSize("equation", 32)).toBe(32);
    expect(rememberedTextSize("graph", 22)).toBe(22);
    expect(rememberedTextSize("table", 20)).toBe(20);
    rememberTextSize("geometry", 30);
    expect(rememberedTextSize("geometry", 18)).toBe(30);
    expect(rememberedTextSize("text", 28)).toBe(40);
  });

  it("ignore a size that makes no sense", () => {
    rememberTextSize("graph", 0);
    rememberTextSize("graph", Number.NaN);
    rememberTextSize("graph", -3);
    expect(rememberedTextSize("graph", 22)).toBe(22);
  });

  it("are not touched by older settings saved without them", () => {
    expect(migrateSettings({ theme: "dark" }, 5)).toEqual({ theme: "dark" });
  });
});
