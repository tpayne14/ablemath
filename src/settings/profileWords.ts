import { FONTS, type SettingsValues } from "./settings";
import type { AccommodationKey, Accommodations, Profile } from "./profiles";

/** What a setting away from its default is called, in a few words; nothing when it isn't worth a mention. */
const WORDS: { [K in AccommodationKey]?: (value: SettingsValues[K]) => string } = {
  buttonSize: (v) =>
    v === "largest" ? "largest buttons" : v === "accessible" ? "accessible buttons" : "compact buttons",
  textScale: (v) => `text ${Math.round(v * 100)}%`,
  font: (v) => FONTS.find((f) => f.value === v)?.label ?? "",
  motion: (v) => (v === "reduce" ? "reduced motion" : v === "full" ? "full motion" : ""),
  scanning: (v) => (v === "one" ? "one switch" : v === "two" ? "two switches" : ""),
  dwell: (v) => (v ? "dwell to click" : ""),
  repeatGuardMs: (v) => (v ? "repeated presses ignored" : ""),
  mathKeyboard: (v) => (v === "big" ? "big math keys" : v === "standard" ? "standard math keys" : ""),
  voiceTap: (v) => (v ? "tap to talk" : "hold to talk"),
  voiceCommands: (v) => (v ? "voice commands" : "no voice commands"),
  voiceURI: (v) => (v ? "a chosen voice" : ""),
  speechRate: (v) => `reading at ${v}×`,
  highlightWords: (v) => (v ? "" : "no word highlight"),
  colorTerms: (v) => (v ? "color-coded terms" : ""),
  keyHints: (v) => (v ? "key hints" : "no key hints"),
  solveHints: (v) => (v ? "" : "no solving hints"),
  showWires: (v) => (v ? "" : "wires hidden"),
  showWireLetters: (v) => (v ? "wire letters" : ""),
};

/**
 * What a profile changes, in words, the biggest things first: "Largest buttons, text 125%, dwell to click". A profile the
 * same as the defaults says so.
 */
export function profileWords(profile: Profile, defaults: Accommodations): string {
  const said = (Object.keys(WORDS) as AccommodationKey[]).flatMap((key) => {
    const value = profile.values[key];
    if (value === undefined || value === defaults[key]) return [];
    const words = (WORDS[key] as (value: unknown) => string)(value);
    return words ? [words] : [];
  });
  if (!said.length) return "The usual settings";
  const line = said.join(", ");
  return line[0]!.toUpperCase() + line.slice(1);
}
