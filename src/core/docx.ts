import JSZip from "jszip";
import { fixText } from "./fixer";
import type { EngineOptions } from "./types";

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Error raised for corrupted, encrypted or unsupported DOCX files. */
export class DocxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DocxError";
  }
}

interface TextNodePart {
  /** The `w:t` element that holds this part of the segment text. */
  node: Element;
  /** Offset of the part inside the segment text (UTF-16 code units). */
  start: number;
  length: number;
}

interface Segment {
  partPath: string;
  text: string;
  parts: TextNodePart[];
  /** Offset of this segment inside the full extracted text. */
  globalStart: number;
}

interface LoadedDocx {
  zip: JSZip;
  documents: Map<string, Document>;
  segments: Segment[];
  text: string;
}

/** XML parts of the DOCX that can contain editable text. */
function textPartPaths(zip: JSZip): string[] {
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  const pick = (re: RegExp) => names.filter((n) => re.test(n)).sort();
  const ordered = [
    "word/document.xml",
    ...pick(/^word\/header[^/]*\.xml$/),
    ...pick(/^word\/footer[^/]*\.xml$/),
    "word/footnotes.xml",
    "word/endnotes.xml",
  ];
  const seen = new Set<string>();
  return ordered.filter((n) => {
    if (seen.has(n) || !names.includes(n)) return false;
    seen.add(n);
    return true;
  });
}

/**
 * Splits a paragraph into text segments at hard breaks (line breaks and tabs),
 * and maps every `w:t` element to its offset inside the segment text.
 * Runs that sit next to each other stay in one segment, so words split across
 * several `w:r` / `w:t` elements are handled as one word.
 */
function collectParagraphSegments(paragraph: Element): Array<{ text: string; parts: TextNodePart[] }> {
  const result: Array<{ text: string; parts: TextNodePart[] }> = [];
  let parts: TextNodePart[] = [];
  let text = "";

  const flush = () => {
    if (text.length > 0) result.push({ text, parts });
    parts = [];
    text = "";
  };

  const walk = (el: Element) => {
    for (const child of Array.from(el.children)) {
      if (child.namespaceURI !== W_NS) continue;
      const local = child.localName;
      if (local === "p") continue; // nested paragraph, processed on its own
      if (local === "t") {
        const value = child.textContent ?? "";
        if (value.length > 0) {
          parts.push({ node: child, start: text.length, length: value.length });
          text += value;
        }
      } else if (local === "br" || local === "cr" || local === "tab") {
        flush();
      } else {
        walk(child);
      }
    }
  };

  walk(paragraph);
  flush();
  return result;
}

async function loadDocx(data: ArrayBuffer): Promise<LoadedDocx> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new DocxError("فایل DOCX خراب است، رمزگذاری شده است یا خوانده نشد.");
  }
  if (!zip.files["word/document.xml"]) {
    throw new DocxError("این فایل یک سند DOCX پشتیبانی‌شده نیست.");
  }

  const parser = new DOMParser();
  const documents = new Map<string, Document>();
  for (const path of textPartPaths(zip)) {
    const entry = zip.file(path);
    if (!entry) continue;
    let xml: string;
    try {
      xml = await entry.async("string");
    } catch {
      throw new DocxError("خواندن بخش‌های فایل DOCX ممکن نشد؛ شاید فایل رمزگذاری شده باشد.");
    }
    const doc = parser.parseFromString(xml, "application/xml");
    if (doc.getElementsByTagNameNS("*", "parsererror").length > 0) {
      throw new DocxError("ساختار XML سند DOCX معتبر نیست یا فایل رمزگذاری شده است.");
    }
    documents.set(path, doc);
  }

  const segments: Segment[] = [];
  for (const [partPath, doc] of documents) {
    const paragraphs = Array.from(doc.getElementsByTagNameNS(W_NS, "p"));
    for (const paragraph of paragraphs) {
      for (const seg of collectParagraphSegments(paragraph)) {
        segments.push({ partPath, text: seg.text, parts: seg.parts, globalStart: 0 });
      }
    }
  }

  let offset = 0;
  for (const seg of segments) {
    seg.globalStart = offset;
    offset += seg.text.length + 1;
  }
  const text = segments.map((s) => s.text).join("\n");

  return { zip, documents, segments, text };
}

/** Extracts the editable text of a DOCX for display in the editor. */
export async function extractDocxText(data: ArrayBuffer): Promise<string> {
  const loaded = await loadDocx(data);
  return loaded.text;
}

function setTText(node: Element, text: string): void {
  node.textContent = text;
  if (/^[ \t\r\n]|[ \t\r\n]$/.test(text)) {
    node.setAttribute("xml:space", "preserve");
  }
}

/**
 * Applies one edit (start/end are offsets inside the segment text) to the
 * underlying `w:t` nodes. The replacement is written into the first run that
 * the edit touches; the covered characters are removed from the other runs.
 * This keeps the formatting and attributes of every run untouched.
 */
function applyEditToSegment(segment: Segment, start: number, end: number, replacement: string): void {
  let inserted = false;
  for (const part of segment.parts) {
    const partStart = part.start;
    const partEnd = part.start + part.length;
    if (partEnd <= start || partStart >= end) continue;
    const text = part.node.textContent ?? "";
    const from = Math.max(start, partStart) - partStart;
    const to = Math.min(end, partEnd) - partStart;
    const updated = inserted ? text.slice(0, from) + text.slice(to) : text.slice(0, from) + replacement + text.slice(to);
    inserted = true;
    setTText(part.node, updated);
  }
}

/**
 * Corrects every text run inside the DOCX and returns a new DOCX blob.
 * Only the `w:t` text of changed words is rewritten; all other zip entries
 * (images, styles, relationships, ...) are kept byte-for-byte.
 */
export async function buildCorrectedDocx(
  data: ArrayBuffer,
  options: EngineOptions,
  manualOverrides: Record<string, string> = {},
): Promise<Blob> {
  const loaded = await loadDocx(data);
  const res = fixText(loaded.text, options);

  type SegmentEdit = { start: number; end: number; replacement: string };
  const editsBySegment = new Map<Segment, SegmentEdit[]>();

  for (const change of res.changes) {
    if (!change.applied) continue;
    const start = change.position;
    const end = start + change.original.length;
    const segment = loaded.segments.find(
      (s) => start >= s.globalStart && end <= s.globalStart + s.text.length,
    );
    // A change that crosses a paragraph/line boundary cannot be mapped safely;
    // skip it instead of producing a broken file.
    if (!segment) continue;
    const localStart = start - segment.globalStart;
    const localEnd = end - segment.globalStart;
    if (localStart < 0 || localEnd <= localStart || localEnd > segment.text.length) continue;
    if (segment.text.slice(localStart, localEnd) !== change.original) continue;

    const replacement = Object.prototype.hasOwnProperty.call(manualOverrides, change.id)
      ? manualOverrides[change.id]
      : change.corrected;
    const list = editsBySegment.get(segment) ?? [];
    list.push({ start: localStart, end: localEnd, replacement });
    editsBySegment.set(segment, list);
  }

  const dirtyParts = new Set<string>();
  for (const [segment, edits] of editsBySegment) {
    // Apply from the end of the segment so earlier offsets stay valid.
    edits.sort((a, b) => b.start - a.start);
    for (const edit of edits) {
      applyEditToSegment(segment, edit.start, edit.end, edit.replacement);
    }
    dirtyParts.add(segment.partPath);
  }

  const serializer = new XMLSerializer();
  for (const path of dirtyParts) {
    const doc = loaded.documents.get(path);
    if (!doc) continue;
    let xml = serializer.serializeToString(doc);
    if (!xml.startsWith("<?xml")) {
      xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n' + xml;
    }
    loaded.zip.file(path, xml);
  }

  return loaded.zip.generateAsync({
    type: "blob",
    mimeType: DOCX_MIME,
    compression: "DEFLATE",
  });
}
