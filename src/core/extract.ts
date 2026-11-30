import { readFile } from "node:fs/promises";
import { basename, extname } from "node:path";

export interface ExtractedDoc {
  file: string;
  text: string;
}

export const SUPPORTED = [".pdf", ".docx", ".txt", ".md"] as const;

/** Normalise extracted text: unify bullets/whitespace, drop empty runs, keep line structure. */
function clean(text: string): string {
  return text
    .replace(/\r/g, "")
    .replace(/[•●▪‣⁃◦]/g, "-")
    .replace(/[ \t ]+/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Plain text of an existing CV. Supports PDF (text-based, not scanned), DOCX, TXT and Markdown. */
export async function extractText(path: string): Promise<ExtractedDoc> {
  const ext = extname(path).toLowerCase();
  if (ext === ".doc") throw new Error(`${basename(path)}: old .doc files aren't supported. Save it as .docx or PDF first.`);
  if (!(SUPPORTED as readonly string[]).includes(ext))
    throw new Error(`${basename(path)}: unsupported file type. Use ${SUPPORTED.join(", ")}.`);
  const buf = await readFile(path);
  let text: string;
  if (ext === ".pdf") {
    const { extractText: pdfText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    text = (await pdfText(pdf, { mergePages: true })).text;
  } else if (ext === ".docx") {
    const mammoth = await import("mammoth");
    text = (await mammoth.extractRawText({ buffer: buf })).value;
  } else {
    text = buf.toString("utf8");
  }
  text = clean(text);
  if (text.length < 80)
    throw new Error(`${basename(path)}: almost no text found. If it's a scanned PDF/image, export a text-based PDF or DOCX instead.`);
  return { file: basename(path), text };
}

export async function extractAll(paths: string[]): Promise<ExtractedDoc[]> {
  return Promise.all(paths.map(extractText));
}

export function joinDocs(docs: ExtractedDoc[]): string {
  return docs.map((d) => `===== ${d.file} =====\n${d.text}`).join("\n\n");
}
