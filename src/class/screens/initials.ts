/** Titles that come before a name, which aren't where its first letter is. */
const TITLES = /^(mr|mrs|ms|miss|mx|dr|prof|coach)\.?$/i;

/** The first letters of someone's first and last names: "PO" for "Ms. Priyanka Oyelaran-Whitfield", "M" for "Maya". */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const named = words.filter((w) => !TITLES.test(w));
  const use = named.length ? named : words;
  const letter = (word: string | undefined) => (word ? ([...word].find((ch) => /\p{L}|\p{N}/u.test(ch)) ?? "") : "");
  return (letter(use[0]) + (use.length > 1 ? letter(use.at(-1)) : "")).toUpperCase() || "?";
}
