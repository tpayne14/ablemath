import { describe, expect, it } from "vitest";
import { makeProfile, readyMadeProfiles } from "./profiles";
import { profileWords } from "./profileWords";
import { DEFAULT_SETTINGS } from "./settings";

const words = (changes: Partial<typeof DEFAULT_SETTINGS>) =>
  profileWords(makeProfile("Test", { ...DEFAULT_SETTINGS, ...changes }), DEFAULT_SETTINGS);

describe("what a profile changes, in words", () => {
  it("says what each ready-made profile is for", () => {
    const said = Object.fromEntries(
      readyMadeProfiles(DEFAULT_SETTINGS).map((p) => [p.name, profileWords(p, DEFAULT_SETTINGS)]),
    );
    expect(said).toEqual({
      Switch:
        "Largest buttons, reduced motion, one switch, repeated presses ignored, big math keys, tap to talk, no key hints",
      "Eye gaze":
        "Largest buttons, text 125%, reduced motion, dwell to click, repeated presses ignored, big math keys, tap to talk",
      Voice: "Accessible buttons, tap to talk",
      "Keyboard only": "No voice commands",
    });
  });

  it("says a font by its name and a speed by its number, and leaves out what stays as it is", () => {
    expect(words({ font: "opendyslexic", speechRate: 0.75 })).toBe("OpenDyslexic, reading at 0.75×");
    expect(words({})).toBe("The usual settings");
  });
});
