/**
 * A math field's placeholder as MathLive shows it. MathLive sets it in math, where spaces are ignored, so words ran
 * together ("Typeafunction", the owner's report, 1 January 2027): words are set as text; math ("y=") stays as it is.
 */
export const mathPlaceholder = (text: string): string => (/\s/.test(text) ? `\\text{${text}}` : text);
