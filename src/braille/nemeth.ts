/**
 * Nemeth braille for a formula (roadmap 2.17, Track H step H1).
 *
 * LaTeX becomes MathML with MathLive's own converter, and the Speech Rule Engine (Apache-2.0) writes the Nemeth cells
 * from it. The engine and its rule files load only when braille is first asked for. The rule files are the app's own
 * (public/sre-mathmaps, copied from the pinned package), so nothing comes from a CDN and the Content-Security-Policy
 * stays as it is. Unicode braille characters (U+2800 to U+28FF) are the result: a screen reader sends them to a
 * braille display as they are.
 */
import { mathmlForBraille } from "./prepare";

export type Braille = { readonly ok: true; readonly cells: string } | { readonly ok: false; readonly error: string };

/** The cells of braille in a string. */
const CELLS = /[⠀-⣿]/;
/** Braille cells and spaces only: anything else is a print character the engine passed through. */
const ONLY_CELLS = /^[⠀-⣿ ]+$/;
/** Invisible marks (apply a function, times, comma, plus) and spaces: nothing is meant to be written for some. */
const UNWRITTEN = /^[\s\u2061-\u2064]$/;

type Engine = typeof import("speech-rule-engine/mjs/index.js");
let engine: Promise<Engine> | undefined;

async function load(): Promise<Engine> {
  engine ??= (async () => {
    await ownParser();
    const sre = await import("speech-rule-engine/mjs/index.js");
    await sre.setupEngine({
      domain: "default",
      style: "default",
      locale: "nemeth",
      modality: "braille",
      markup: "none",
    });
    await sre.engineReady();
    return sre;
  })();
  return engine;
}

/**
 * The engine reads its MathML with `DOMParser`, which Trusted Types treats as an HTML sink, and the board's policies
 * (rightly) strip MathML. So the engine is given a parser of its own that never touches that sink: `@xmldom/xmldom`
 * (an audited XML parser, already one of the engine's dependencies) reads the text, and the elements are copied into
 * a real document with `createElementNS`. No policy is added or loosened.
 */
function copyInto(doc: Document, from: XmlNode): Node | null {
  if (from.nodeType === 1) {
    const el = doc.createElementNS(from.namespaceURI ?? MATHML, from.localName);
    for (let i = 0; i < (from.attributes?.length ?? 0); i++) {
      const attr = from.attributes![i]!;
      if (/^on/i.test(attr.name)) continue;
      el.setAttribute(attr.name, attr.value);
    }
    for (let c = from.firstChild; c; c = c.nextSibling) {
      const copy = copyInto(doc, c);
      if (copy) el.appendChild(copy);
    }
    return el;
  }
  if (from.nodeType === 3) return doc.createTextNode(from.nodeValue ?? "");
  return null;
}

const MATHML = "http://www.w3.org/1998/Math/MathML";

type XmlNode = {
  nodeType: number;
  namespaceURI: string | null;
  localName: string;
  nodeValue: string | null;
  attributes?: { length: number; [i: number]: { name: string; value: string } };
  firstChild: XmlNode | null;
  nextSibling: XmlNode | null;
};

async function ownParser(): Promise<void> {
  const [{ DOMParser: XmlParser }, { SystemExternal }] = await Promise.all([
    import("@xmldom/xmldom"),
    import("speech-rule-engine/mjs/common/system_external.js"),
  ]);
  class SafeParser {
    parseFromString(text: string): Document {
      const parsed = new XmlParser({ onError: () => undefined }).parseFromString(text, "text/xml") as unknown as {
        documentElement: XmlNode | null;
      };
      const doc = document.implementation.createDocument(null, null, null);
      if (parsed.documentElement) {
        const root = copyInto(doc, parsed.documentElement);
        if (root) doc.appendChild(root);
      }
      return doc;
    }
  }
  (SystemExternal as unknown as { xmldom: unknown }).xmldom = {
    DOMParser: SafeParser,
    XMLSerializer: window.XMLSerializer,
  };
}

/**
 * Whether the engine has cells for every sign in the formula. For a sign it has no rule for (∏, ¬, ⋆) it writes
 * nothing, which would leave it out of the braille without a word: better to say it can't be written.
 */
function hasEverySign(sre: Engine, mathml: string): boolean {
  const signs = new Set<string>();
  for (const [, text] of mathml.matchAll(/<m[io](?: [^>]*)?>([^<]*)<\/m[io]>/g)) {
    const sign = text!
      .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
      .replace("&lt;", "<")
      .replace("&gt;", ">")
      .replace("&amp;", "&");
    if ([...sign].length === 1 && !UNWRITTEN.test(sign)) signs.add(sign);
  }
  return [...signs].every((sign) => {
    const text = sign === "<" ? "&lt;" : sign === "&" ? "&amp;" : sign;
    return CELLS.test(sre.toSpeech(`<math xmlns="${MATHML}"><mo>${text}</mo></math>`));
  });
}

/** A formula in Nemeth braille, or a plain reason it can't be written. Never throws. */
export async function toNemeth(latex: string): Promise<Braille> {
  const text = latex.trim();
  if (!text) return { ok: false, error: "There is nothing to write in braille" };
  const cannot = { ok: false, error: "Can't write that in braille yet" } as const;
  try {
    const mathml = mathmlForBraille(text);
    const sre = await load();
    const raw = sre.toSpeech(`<math xmlns="${MATHML}">${mathml}</math>`);
    const cells = raw.replace(/\s+/g, " ").trim();
    if (!ONLY_CELLS.test(cells) || !hasEverySign(sre, mathml)) return cannot;
    return { ok: true, cells };
  } catch {
    return cannot;
  }
}
