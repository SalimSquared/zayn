// Shared frontend types. These mirror the FastAPI backend response shapes
// (see engine/api/routes/documents.py and engine/api/routes/health.py).

export type BackendStatus = "checking" | "connected" | "offline";

export interface HealthResponse {
  status: string;
  app: string;
}

/** A document entry as returned by GET /documents and POST /documents/import. */
export interface DocumentSummary {
  document_id: string;
  original_filename: string;
  stored_pdf_path: string;
  extracted_json_path: string;
  page_count: number;
  block_count: number;
  segment_count: number;
  parser: string;
  created_at: string;
}

/** POST /documents/import response: a DocumentSummary plus a status field. */
export interface ImportDocumentResponse extends DocumentSummary {
  status: string;
}

/** A sentence-like reading unit from GET /documents/{id}/segments. */
export interface Segment {
  id: string;
  page_number: number;
  block_id: string;
  segment_index: number;
  original_text: string;
  display_text: string;
  clean_tts_text: string;
  language: string;
}

export interface SegmentsResponse {
  document_id: string;
  segments: Segment[];
}

/** POST /tts/segments/{document_id}/{segment_id} response. */
export interface SegmentTtsResponse {
  status: string;
  document_id: string;
  segment_id: string;
  voice_profile: string;
  language: string;
  cached: boolean;
  audio_path: string;
  audio_url: string;
  duration_ms: number | null;
}
