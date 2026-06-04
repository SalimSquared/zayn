import type { DocumentSummary, ParserChoice } from "../../types";

export type ReaderPanelSection =
  | "library"
  | "import"
  | "passage"
  | "audio"
  | "notes"
  | "more";

export const READER_PANEL_TITLES: Record<ReaderPanelSection, string> = {
  library: "Library",
  import: "Import",
  passage: "Passage",
  audio: "Audio",
  notes: "Notes",
  more: "More",
};

export const OCR_OPTIONS: { value: ParserChoice; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "pymupdf", label: "Fast Local · PyMuPDF" },
  { value: "mistral_ocr", label: "Cloud Advanced · Mistral OCR" },
];

export function documentMeta(document: DocumentSummary): string {
  const kind = document.source_kind === "text" ? "Text" : "PDF";
  const count =
    document.source_kind === "text"
      ? `${document.segment_count} segments`
      : `${document.page_count} pages`;
  return `${kind} · ${count}`;
}
