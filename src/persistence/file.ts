import type { WorkspaceDocument } from "../doc/types";
import { DocumentFormatError, validateDocument } from "../doc/validate";

export const FILE_FORMAT = "ablemath";
/** The `format` of files saved while the app was called MathCanvas. They still open. */
const OLD_FILE_FORMAT = "mathcanvas";
export const FILE_EXTENSION = ".ablemath.json";
/**
 * The largest board file that is opened: a much bigger one can freeze the tab. A board saved online holds up to 20 MB
 * (shared/boards.ts, BOARD_BYTES_MAX); written out as a file, indented, it takes more, so this leaves room for that.
 */
export const FILE_MAX_MB = 50;
export const FILE_MAX_BYTES = FILE_MAX_MB * 1024 * 1024;

export interface AbleMathFile {
  readonly format: typeof FILE_FORMAT;
  readonly schemaVersion: 1;
  readonly exportedAt: string;
  readonly document: WorkspaceDocument;
}

export function serializeDocument(doc: WorkspaceDocument, now = new Date()): string {
  const file: AbleMathFile = { format: FILE_FORMAT, schemaVersion: 1, exportedAt: now.toISOString(), document: doc };
  return JSON.stringify(file, null, 2);
}

const NOT_OURS = `It isn't an AbleMath board: one saved with Save file ends in ${FILE_EXTENSION}.`;

/** Parses an exported file. Throws DocumentFormatError with a message a student can act on. */
export function parseDocumentFile(text: string): WorkspaceDocument {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new DocumentFormatError(NOT_OURS);
  }
  const format = typeof data === "object" && data !== null ? (data as { format?: unknown }).format : undefined;
  if (format !== FILE_FORMAT && format !== OLD_FILE_FORMAT) {
    throw new DocumentFormatError(NOT_OURS);
  }
  try {
    return validateDocument((data as { document?: unknown }).document);
  } catch (error) {
    // What is wrong with it stays in the message, for whoever is asked to help.
    if (error instanceof DocumentFormatError && !/version/.test(error.message))
      throw new DocumentFormatError(`Part of the file is damaged: ${error.message}`);
    throw error;
  }
}

/** A board file picked on this device. One that is too big is refused before any of it is read. */
export async function readBoardFile(file: Pick<File, "size" | "text">): Promise<WorkspaceDocument> {
  if (file.size > FILE_MAX_BYTES) {
    throw new DocumentFormatError(`It is too big: a board file can be up to ${FILE_MAX_MB} MB.`);
  }
  return parseDocumentFile(await file.text());
}

export function exportFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `ablemath-${stamp}${FILE_EXTENSION}`;
}

/** Saves the document as a file through the browser's normal download. */
export function downloadDocument(doc: WorkspaceDocument): string {
  const name = exportFileName();
  const blob = new Blob([serializeDocument(doc)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return name;
}
