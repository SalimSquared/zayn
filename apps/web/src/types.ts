// Shared frontend types. These mirror the FastAPI backend response shapes
// (see engine/api/routes/documents.py and engine/api/routes/health.py).

export type BackendStatus =
  | "checking"
  | "starting"
  | "connected"
  | "offline"
  | "error";

/** PDF parser backend chosen at import time. */
export type ParserChoice = "pymupdf" | "docling" | "mistral_ocr" | "auto";

export interface OcrCropMargins {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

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
  source_kind?: "pdf" | "text";
  import_mode?: "normal" | "large_document";
  section_size_pages?: number;
  total_sections?: number;
  parsed_sections_count?: number;
  active_section_index?: number;
  parser_status?: string;
  sections?: DocumentSection[];
}

/** POST /documents/import response: a DocumentSummary plus a status field. */
export interface ImportDocumentResponse extends DocumentSummary {
  status: string;
  first_section_status?: DocumentSectionStatus;
  message?: string;
}

export interface ImportTextDocumentRequest {
  title?: string;
  text: string;
  project_id?: string;
}

export interface TextDocumentSourceResponse {
  document_id: string;
  title: string;
  text: string;
  character_count: number;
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
  is_skipped: boolean;
  skip_reason: string | null;
}

export interface SegmentsResponse {
  document_id: string;
  segments: Segment[];
  section?: DocumentSection | null;
  sections?: DocumentSection[];
}

export type DocumentSectionStatus = "pending" | "parsing" | "ready" | "failed";

export interface DocumentSection {
  section_id: string;
  document_id: string;
  index: number;
  page_start: number;
  page_end: number;
  parser: string;
  status: DocumentSectionStatus;
  segment_count: number;
  block_count: number;
  error_message?: string | null;
  extracted_json_path: string;
  ocr_crop_margins?: OcrCropMargins;
  created_at: string;
  updated_at: string;
}

export interface DocumentSectionsResponse {
  document_id: string;
  import_mode: "normal" | "large_document";
  page_count?: number;
  section_size_pages?: number;
  total_sections?: number;
  parsed_sections_count?: number;
  active_section_index?: number;
  parser_status?: string;
  sections: DocumentSection[];
}

export interface SectionParseResponse {
  status: string;
  document_id: string;
  section: DocumentSection;
  segments: Segment[];
}

export interface PrepareFullDocumentResponse {
  status: "ok" | "partial";
  document_id: string;
  parser: string;
  parsed_count: number;
  failed_count: number;
  failed: Array<{ section_id?: string; detail: unknown }>;
  coverage: {
    page_count: number;
    parsed_page_count: number;
    coverage_percent: number;
    is_fully_parsed: boolean;
  };
  sections: DocumentSection[];
}

/** POST /tts/segments/{document_id}/{segment_id} response. */
export interface SegmentTtsResponse {
  status: string;
  document_id: string;
  segment_id: string;
  voice_profile: string;
  tts_provider?: string;
  voice?: string;
  language: string;
  cached: boolean;
  audio_path: string;
  audio_url: string;
  duration_ms: number | null;
  timings?: SegmentTtsTimings;
}

export interface MessageTtsResponse extends Omit<SegmentTtsResponse, "segment_id"> {
  conversation_id: string;
  message_id: string;
}

export interface SegmentTtsTimings {
  provider?: string;
  voice?: string;
  configured_device: string;
  resolved_device: string;
  model_class: string;
  language: string;
  text_chars: number;
  model_load_ms: number;
  generation_ms: number;
  save_ms: number;
  total_ms: number;
  audio_duration_ms: number | null;
  real_time_factor: number | null;
}

export interface TtsDiagnosticEntry {
  timestamp: string;
  source: "playback" | "benchmark";
  document_id: string | null;
  segment_id: string | null;
  cached: boolean;
  duration_ms: number | null;
  provider_requested?: string;
  provider_used?: string;
  timings: SegmentTtsTimings;
}

export interface TtsVoiceProfileStatus {
  profile_id: string;
  profile_json_exists: boolean;
  english_reference_exists: boolean;
  arabic_reference_exists: boolean;
  profile_dir: string;
  expected_english_reference: string;
  expected_arabic_reference: string;
  ready_for_english: boolean;
  ready_for_arabic: boolean;
  data_dir?: string;
}

export interface TtsStatusResponse {
  tts_provider: string;
  provider_label: string;
  voice: string;
  configured_device: string;
  resolved_device: string;
  english_model_loaded: boolean;
  arabic_model_loaded: boolean;
  loaded_model_devices: Record<string, string>;
  voice_profile_ready: boolean;
  data_dir: string;
  voice_profile: TtsVoiceProfileStatus;
  azure_speech?: {
    provider: string;
    label: string;
    configured: boolean;
    api_key_configured: boolean;
    region: string;
    voice: string;
    output_format: string;
    sdk_available: boolean;
  };
  providers?: Record<string, {
    label: string;
    available: boolean;
    configured: boolean;
    voice: string;
  }>;
}

export interface TtsBenchmarkRequest {
  text: string;
  language: "en" | "ar";
  provider?: "azure_speech" | "cartesia" | "chatterbox" | "none";
  voice?: string;
  voice_profile: "zayn";
}

export interface TtsBenchmarkResponse {
  status: string;
  voice_profile: string;
  tts_provider?: string;
  provider_requested?: string;
  provider_used?: string;
  voice?: string;
  language: string;
  cached: boolean;
  audio_path: string;
  audio_url: string;
  duration_ms: number | null;
  timings: SegmentTtsTimings;
}

export interface VoiceStatusResponse {
  status: "ready" | "missing_key" | "unavailable" | "error";
  provider: "none" | "openai" | "groq_future" | "local_whisper_future" | "custom_endpoint_future" | string;
  provider_label: string;
  configured: boolean;
  supports_transcription: boolean;
  cloud?: boolean;
  local?: boolean;
  implemented?: boolean;
  model?: string;
  privacy_note?: string;
  retention_note?: string;
  supported_formats?: string[];
  max_duration_seconds?: number;
  max_audio_mb?: number;
  supports_prompt?: boolean;
  language?: string;
  store_audio?: boolean;
  show_provider_badge?: boolean;
  user_message: string;
  safety: {
    explicit_user_initiated: boolean;
    background_listening: boolean;
    transcript_preview_required: boolean;
    auto_execute: boolean;
    wake_word_enabled?: boolean;
    clap_enabled?: boolean;
  };
  retention?: {
    audio_saved_permanently: boolean;
    transcript_treated_like_typed_command: boolean;
  };
}

export interface VoiceTranscriptionResponse {
  status: "completed" | "ok" | "unavailable" | "error";
  text: string;
  provider: string;
  provider_label?: string;
  provider_requested?: string;
  provider_used?: string;
  model?: string;
  endpoint?: string;
  detected_language?: string | null;
  processing_ms?: number | null;
  cloud?: boolean;
  error_code?: string | null;
  confidence?: number | null;
  duration_ms?: number | null;
  source?: string;
  surface?: string;
  user_message?: string | null;
}

// --- document filter settings (Reading Area + text/layout filters) ---

export interface ReadingAreaSettings {
  enabled: boolean;
  top_percent: number;
  bottom_percent: number;
  left_percent: number;
  right_percent: number;
  overlap_threshold: number;
}

export interface TextFilterSettings {
  remove_round_brackets: boolean;
  remove_square_brackets: boolean;
  remove_curly_brackets: boolean;
  remove_urls: boolean;
  remove_citations: boolean;
  remove_repeated_whitespace: boolean;
  skip_empty_segments: boolean;
}

export interface LayoutFilterSettings {
  skip_page_numbers: boolean;
  skip_repeated_headers_footers: boolean;
}

export interface FilterSettings {
  reading_area: ReadingAreaSettings;
  text_filters: TextFilterSettings;
  layout_filters: LayoutFilterSettings;
}

/** GET /documents/{id}/filters response. */
export interface DocumentFiltersResponse {
  document_id: string;
  settings: FilterSettings;
}

/** POST /documents/{id}/filters response. */
export interface ApplyFiltersResponse {
  status: string;
  document_id: string;
  settings: FilterSettings;
  segment_count_before: number;
  segment_count_after: number;
  skipped_segment_count: number;
  skip_reasons: Record<string, number>;
  segments: Segment[];
}

export interface ParserStatus {
  available: boolean;
  label: string;
  reason?: string;
  configured?: boolean;
  enabled?: boolean;
  api_key_configured?: boolean;
  sdk_available?: boolean;
  model?: string;
  worker_path?: string;
  default_worker_path?: string;
  setup_available?: boolean;
  version?: string | null;
}

export interface ParserStatusResponse {
  pymupdf: ParserStatus;
  docling: ParserStatus;
  mistral_ocr: ParserStatus;
  auto: ParserStatus;
}

export interface CloudParseEstimateResponse {
  document_id: string;
  scope: "section" | "document" | "full_document";
  pages: number;
  page_start: number;
  page_end: number;
  estimated_cost_usd: number;
  section_count?: number;
  message?: string;
}

export interface DocumentAuditResponse {
  document_id: string;
  parser: string;
  page_count: number;
  block_count: number;
  segment_count: number;
  average_chars_per_page: number;
  language_counts: Record<string, number>;
  warnings: string[];
  repeated_headers_footers: Array<{text: string, page_count: number}>;
  page_number_candidates: Array<{text: string, page_number: number}>;
  edge_block_count: number;
  possible_multi_column: boolean;
  possible_scanned: boolean;
  recommendation: string;
  recommendation_reason: string;
}

export interface ReprocessDocumentResponse {
  status: string;
  document_id: string;
  parser: string;
  page_count: number;
  segment_count: number;
}

// --- Assistant Types ---

export interface AssistantStatusResponse {
  configured: boolean;
  provider: string | null;
  provider_label?: string | null;
  model: string | null;
  reason: string;
}

export interface ModelRoleStatus {
  role: string;
  display_label: string;
  preferred_label: string;
  provider: string;
  provider_label: string;
  model: string;
  configured: boolean;
  requires_api_key: boolean;
  status: "configured" | "missing_key" | "unavailable" | "error" | "fallback";
  user_message: string;
  fallback_available: boolean;
  use_cases: string;
}

export interface ModelRolesStatusResponse {
  status: string;
  roles: ModelRoleStatus[];
  summary: {
    serious_reasoning_configured: boolean;
    fast_routing_configured: boolean;
    deterministic_fallback: boolean;
  };
}

export interface GeneralAskResponse {
  status: string;
  answer: string;
  provider: string;
  model: string;
}

export type AssistantMode =
  | "ask"
  | "teach"
  | "drill"
  | "source_check"
  | "notes"
  | "driving_lecture";

/** A passage the user highlighted in the reader, captured for Zayn context. */
export interface ReaderSelection {
  type: "reader_selection";
  text: string;
  document_id: string;
  segment_ids: string[];
  page_start: number | null;
  page_end: number | null;
  block_ids: string[];
  char_count: number;
  source_label: string;
}

export interface AskDocumentRequest {
  question?: string;
  active_segment_id?: string;
  mode: AssistantMode;
  conversation_id?: string;
  selected_context?: ReaderSelection | null;
}

export interface AskProjectRequest {
  question?: string;
  mode: AssistantMode;
  conversation_id?: string;
  active_document_id?: string | null;
  selected_context?: ReaderSelection | null;
}

export interface AskDocumentResponse {
  status: string;
  answer: string;
  mode: AssistantMode;
  document_id: string;
  conversation_id?: string;
  conversation?: ZaynConversation;
  messages?: ConversationMessage[];
  user_message?: ConversationMessage;
  assistant_message?: ConversationMessage;
  summary?: string;
  summary_updated_at?: string | null;
  learning_profile?: LearningProfileId;
  active_segment_id?: string;
  context_segment_ids: string[];
  retrieval_used: boolean;
  retrieved_segment_ids: string[];
  proposed_actions?: ZaynAction[];
  router_intents?: string[];
  context_trace?: ZaynContextTrace;
  provider: string;
  model: string;
}

export interface AskProjectResponse extends Omit<AskDocumentResponse, "document_id" | "active_segment_id"> {
  scope: "project";
  project_id: string;
  active_document_id?: string | null;
}

export type LearningProfileId = "deep_learning" | "academic_study";

export interface LearningProfileStatus {
  id: LearningProfileId;
  label: string;
  path: string;
  exists: boolean;
  loaded: boolean;
  char_count: number;
  last_modified?: number | null;
  warning?: string;
}

export interface LearningProfilesStatusResponse {
  profiles: Record<LearningProfileId, LearningProfileStatus>;
  default_profile: LearningProfileId;
}

export interface PersonalContextStatusResponse {
  id: "working_with_salim";
  label: string;
  enabled: boolean;
  path: string;
  exists: boolean;
  loaded: boolean;
  char_count: number;
  last_modified?: number | null;
  warning?: string;
}

export interface DocumentLearningProfileResponse {
  document_id: string | null;
  selected_profile: LearningProfileId;
  profile: LearningProfileStatus;
  default_profile: LearningProfileId;
}

export interface ZaynConversation {
  id: string;
  document_id: string;
  scope?: "document" | "project" | string;
  project_id?: string | null;
  active_document_id?: string | null;
  title: string;
  created_at: string;
  updated_at: string;
  summary?: string | null;
  summary_updated_at?: string | null;
  memory_items?: MemoryItem[];
  last_summarized_message_id?: string | null;
  last_summarized_at?: string | null;
  metadata?: Record<string, unknown>;
  message_count?: number;
  messages?: ConversationMessage[];
}

export interface MemoryItem {
  id: string;
  type: "concept" | "question" | "weak_point" | "artifact" | "insight" | "todo" | string;
  text: string;
  source_conversation_id?: string | null;
  source_message_ids?: string[];
  created_at: string;
}

export interface ConversationSummaryResponse {
  status?: string;
  document_id: string;
  conversation_id: string;
  conversation?: ZaynConversation;
  summary: string;
  summary_updated_at: string | null;
  last_summarized_message_id?: string | null;
  message_count?: number;
  memory_items: MemoryItem[];
}

export interface WorkspaceMemoryResponse {
  document_id: string;
  summary: string;
  memory_items: MemoryItem[];
  updated_at: string | null;
}

export type WeakPointStatus = "open" | "closed" | "archived";
export type MasteryLevel = "new" | "weak" | "improving" | "solid";
export type DrillStatus = "queued" | "answered" | "missed" | "mastered";

export interface WeakPoint {
  id: string;
  title: string;
  description: string;
  status: WeakPointStatus;
  source_conversation_id: string | null;
  source_message_ids: string[];
  source_segment_ids: string[];
  learning_profile: string | null;
  created_at: string;
  updated_at: string;
  last_reviewed_at: string | null;
  mastery: MasteryLevel;
  tags: string[];
}

export interface DrillItem {
  id: string;
  weak_point_id: string | null;
  question: string;
  expected_answer: string;
  status: DrillStatus;
  created_at: string;
  updated_at: string;
  last_answer: string | null;
  last_feedback: string | null;
}

export interface LearningTrace {
  document_id: string;
  weak_points: WeakPoint[];
  drill_items: DrillItem[];
  updated_at: string | null;
}

export interface WeakPointResponse {
  status: string;
  weak_point: WeakPoint;
  trace: LearningTrace;
}

export interface DrillItemResponse {
  status: string;
  drill_item: DrillItem;
  trace: LearningTrace;
}

export type LocalTaskStatus = "open" | "in_progress" | "completed" | "canceled" | "archived";
export type LocalTaskPriority = "low" | "normal" | "high";
export type LocalTaskKind = "task" | "follow_up";

export interface LocalTask {
  id: string;
  title: string;
  description: string;
  kind: LocalTaskKind;
  status: LocalTaskStatus;
  priority: LocalTaskPriority;
  due_date: string | null;
  reminder_at: string | null;
  document_id: string | null;
  conversation_id: string | null;
  source_message_ids: string[];
  tags: string[];
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  metadata: Record<string, unknown>;
}

export type ZaynActionStatus =
  | "proposed"
  | "confirmed"
  | "completed"
  | "canceled"
  | "failed";

export type ZaynActionType =
  | "create_task"
  | "create_follow_up"
  | "save_note"
  | "save_artifact"
  | "create_weak_point"
  | "create_drill_item"
  | "create_apple_reminder"
  | "create_calendar_event";

export interface ZaynAction {
  id: string;
  type: ZaynActionType;
  label: string;
  title: string;
  description: string;
  payload: Record<string, unknown>;
  source: {
    document_id?: string | null;
    conversation_id?: string | null;
    source_message_ids?: string[];
  };
  status: ZaynActionStatus;
  requires_confirmation: boolean;
  created_at: string;
  updated_at: string;
  result?: Record<string, unknown> | null;
  error?: string | null;
}

export interface TasksResponse {
  status: string;
  tasks: LocalTask[];
}

export interface TaskResponse {
  status: string;
  task: LocalTask;
}

export interface TaskSummary {
  total: number;
  open: number;
  completed: number;
  archived: number;
  due_today: number;
  overdue: number;
  upcoming: number;
  high_priority_open: number;
  next_tasks: LocalTask[];
  due_today_tasks: LocalTask[];
  overdue_tasks: LocalTask[];
}

export interface TaskSummaryResponse {
  status: string;
  summary: TaskSummary;
}

export interface ClearCompletedTasksResponse {
  status: string;
  archived_count: number;
  tasks: LocalTask[];
}

export interface ActionsResponse {
  status: string;
  actions: ZaynAction[];
  definitions?: Array<{
    type: ZaynActionType;
    label: string;
    requires_confirmation: boolean;
  }>;
}

export interface ActionResponse {
  status: string;
  action: ZaynAction;
  result?: Record<string, unknown> | null;
}

export type ZaynActionHistoryStatus =
  | "planned"
  | "previewed"
  | "confirmed"
  | "executing"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "blocked"
  | "future";

export interface ZaynActionHistoryRecord {
  id?: string;
  planId: string;
  actionId: string;
  actionTitle: string;
  source: string;
  surface: string;
  safety: string;
  decision: string;
  status: ZaynActionHistoryStatus;
  summary: string;
  userInputPreview?: string;
  resultPreview?: string;
  createdAt: string;
  completedAt?: string;
  requiresConfirmation: boolean;
  blockedReason?: string;
}

export interface ZaynActionPermissionSettings {
  readOnlyAutoRun: boolean;
  navigationAutoRun: boolean;
  ttsRequiresConfirmation: boolean;
  localTaskWritesRequireConfirmation: boolean;
  obsidianWritesRequireApply: boolean;
  projectMemoryRequiresConfirmation: boolean;
  externalActionsEnabled: boolean;
  voiceTranscriptRequiresPreview: boolean;
  storeActionHistory: boolean;
  storeCommandTextPreview: boolean;
  storeFullVoiceTranscript: boolean;
}

export interface ZaynLockedActionRule {
  key: keyof ZaynActionPermissionSettings | string;
  label: string;
  value: boolean;
  locked: boolean;
}

export interface ActionHistoryResponse {
  status: string;
  records: ZaynActionHistoryRecord[];
  permissions: ZaynActionPermissionSettings;
  locked_rules: ZaynLockedActionRule[];
}

export interface ActionHistoryAppendResponse {
  status: string;
  stored: boolean;
  record: ZaynActionHistoryRecord | null;
}

export interface ActionHistoryClearResponse {
  status: string;
  cleared: number;
}

export interface ActionPermissionsResponse {
  status: string;
  permissions: ZaynActionPermissionSettings;
  locked_rules: ZaynLockedActionRule[];
}

export interface ActivityEvent {
  id: string;
  type: string;
  title: string;
  description: string;
  created_at: string;
  source: Record<string, unknown>;
  metadata: Record<string, unknown>;
  status: "info" | "pending" | "completed" | "failed" | "canceled";
}

export interface ActivityResponse {
  status: string;
  events: ActivityEvent[];
}

export interface AppleIntegrationStatus {
  available: boolean;
  permission_state: "unknown" | "working" | "denied" | "error" | "unavailable" | string;
  message: string;
}

export interface AppleStatusResponse {
  platform: string;
  calendar: AppleIntegrationStatus;
  reminders: AppleIntegrationStatus;
}

export interface AppleCalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  calendar_name: string;
  location?: string;
  notes?: string;
  all_day?: boolean;
}

export interface AppleReminder {
  id: string;
  title: string;
  due_date?: string | null;
  completed: boolean;
  list_name: string;
  notes?: string;
}

export interface BriefingSection {
  title: string;
  items: Array<{
    text: string;
    metadata?: Record<string, unknown>;
  }>;
}

export interface MorningBriefingResponse {
  date: string;
  created_at: string;
  status: string;
  sections: BriefingSection[];
  markdown: string;
  spoken_text: string;
  source_counts: Record<string, number>;
}

export interface ObsidianSearchResult {
  path: string;
  relative_path?: string;
  title: string;
  snippet: string;
  score: number;
  modified?: number;
}

export interface ObsidianSearchResponse {
  status: string;
  query: string;
  vault_path?: string;
  results: ObsidianSearchResult[];
}

export type KnowledgeWeaveNoteType =
  | "auto"
  | "source_note"
  | "reading_map"
  | "source_glossary"
  | "concept_note"
  | "claim_note"
  | "question_note"
  | "bridge_note"
  | "term_note"
  | "conversation_distillation"
  | "highlight_note";

export type KnowledgeWeaveDestinationHint =
  | "auto"
  | "document_notes"
  | "document_glossary"
  | "project_source_note"
  | "project_source_glossary"
  | "project_synthesis"
  | "project_question"
  | "project_output"
  | "universal_knowledge"
  | "knowledge_concepts"
  | "knowledge_claims"
  | "knowledge_questions"
  | "knowledge_bridges"
  | "working_memory";

export interface KnowledgeWeaveRequest {
  project_id?: string | null;
  active_document_id?: string | null;
  document_id?: string | null;
  conversation_id?: string | null;
  message_id?: string | null;
  selected_context?: ReaderSelection | null;
  user_note?: string;
  note_type_hint?: KnowledgeWeaveNoteType;
  destination_hint?: KnowledgeWeaveDestinationHint;
  include_vault_candidates?: boolean;
  allow_new_link_suggestions?: boolean;
}

export type KnowledgeCaptureSourceType =
  | "reader_selection"
  | "document_explanation"
  | "document_summary"
  | "project_summary"
  | "trace_term_result"
  | "project_synthesis"
  | "day_plan"
  | "morning_briefing"
  | "task_note"
  | "user_text"
  | "companion_result"
  | "home_result";

export interface KnowledgeCaptureSource {
  sourceId: string;
  sourceType: KnowledgeCaptureSourceType;
  title: string;
  body: string;
  excerpt?: string | null;
  sourceDocumentId?: string | null;
  sourceDocumentTitle?: string | null;
  sourceProjectId?: string | null;
  sourceProjectTitle?: string | null;
  activeQuestion?: string | null;
  traceTerm?: string | null;
  createdAt: string;
  modelRole?: string | null;
  originatingSurface?: string | null;
  actionResultId?: string | null;
  preferredDestinationId?: ObsidianNoteDestinationId | null;
}

export type ObsidianNoteDestinationId =
  | "source_note"
  | "project_note"
  | "project_question_note"
  | "project_synthesis"
  | "universal_knowledge"
  | "daily_plan_note"
  | "task_followup_note"
  | "working_memory";

export interface ObsidianNoteDestination {
  id: ObsidianNoteDestinationId;
  label: string;
  description: string;
  weaveDestinationHint: KnowledgeWeaveDestinationHint;
  available: boolean;
  unavailableReason?: string | null;
}

export interface KnowledgeWeaveHistoryItem {
  id: string;
  title: string;
  sourceType?: string | null;
  destination: string;
  status: "previewed" | "applied" | "queued" | "discarded" | "failed";
  createdAt: string;
  appliedAt?: string | null;
  vaultPath?: string | null;
  sourceDocumentTitle?: string | null;
  sourceProjectTitle?: string | null;
  actionResultId?: string | null;
  previewExcerpt: string;
  errorMessage?: string | null;
}

export interface KnowledgeWeaveHistoryResponse {
  status: string;
  items: KnowledgeWeaveHistoryItem[];
}

export interface KnowledgeWeaveLink {
  title: string;
  path: string;
  reason?: string;
}

export interface KnowledgeWeaveSuggestion {
  title: string;
  suggested_type: string;
  reason?: string;
}

export interface KnowledgeWeaveUpdate {
  target: string;
  managed_section: string;
  operation: string;
  content: string;
}

export interface KnowledgeWeaveValidation {
  ok: boolean;
  warnings: string[];
  errors: string[];
}

export interface KnowledgeWeaveCandidate {
  title: string;
  path: string;
  note_type?: string | null;
  excerpt: string;
  reason: string;
  score: number;
  exists: boolean;
}

export interface KnowledgeWeavePreviewResponse {
  status: string;
  plan_id: string;
  document_id?: string | null;
  conversation_id?: string | null;
  message_id?: string | null;
  note_type: string;
  title: string;
  destination_path: string;
  markdown: string;
  existing_links_used: KnowledgeWeaveLink[];
  new_link_suggestions: KnowledgeWeaveSuggestion[];
  proposed_updates: Record<string, KnowledgeWeaveUpdate[]>;
  validation: KnowledgeWeaveValidation;
  warnings: string[];
  confidence: string;
  candidate_notes: KnowledgeWeaveCandidate[];
  resolved_links: KnowledgeLinkResolution[];
  missing_note_plans: KnowledgeMissingNotePlan[];
}

export interface KnowledgeLinkResolution {
  raw_link: string;
  canonical_title: string;
  exists: boolean;
  exists_via_alias: boolean;
  existing_path: string;
  likely_type: string;
  scope: "global" | "document" | "unknown";
  importance: "low" | "medium" | "high";
  recommended_action: "use_existing" | "create_seed_note" | "queue" | "leave_unresolved" | "reject";
  suggested_path: string;
  reason: string;
}

export interface KnowledgeMissingNotePlan {
  title: string;
  note_type: string;
  scope: "global" | "document";
  path: string;
  seed_markdown: string;
  aliases: string[];
}

export type KnowledgeWeaveApplyMode = "create_note" | "create_note_and_update_maps" | "queue_only";

export interface KnowledgeWeaveApplyResponse {
  status: string;
  plan_id: string;
  apply_mode: KnowledgeWeaveApplyMode;
  created_files: string[];
  updated_files: string[];
  created_seed_notes: string[];
  queued: boolean;
  already_applied: boolean;
  warnings: string[];
}

export interface ConversationMessage {
  id: string;
  conversation_id: string;
  document_id: string;
  scope?: "document" | "project" | string;
  project_id?: string | null;
  role: "user" | "assistant" | "system";
  mode: string;
  content: string;
  active_segment_id: string | null;
  context_segment_ids: string[] | null;
  provider?: string | null;
  model?: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface ConversationsResponse {
  document_id: string;
  conversations: ZaynConversation[];
}

export interface ProjectConversationsResponse {
  project_id: string;
  conversations: ZaynConversation[];
}

export interface ConversationMessagesResponse {
  document_id: string;
  conversation: ZaynConversation;
  messages: ConversationMessage[];
}

export interface ProjectConversationMessagesResponse {
  project_id: string;
  conversation: ZaynConversation;
  messages: ConversationMessage[];
}

// --- Search Types ---

export interface SearchSegmentResult {
  segment_id: string;
  page_number: number;
  block_id: string;
  segment_index: number;
  text: string;
  score: number;
}

export interface DocumentSearchResponse {
  document_id: string;
  query: string;
  results: SearchSegmentResult[];
}

// --- Workspace Types ---

export interface ReadingProgress {
  document_id: string;
  active_segment_id: string | null;
  current_segment_index: number;
  playback_rate: number;
  updated_at: string | null;
}

export interface AssistantMessage {
  id: string;
  document_id: string;
  role: "user" | "assistant" | "system";
  mode: string;
  content: string;
  active_segment_id: string | null;
  context_segment_ids: string[] | null;
  provider: string | null;
  model: string | null;
  created_at: string;
}

export interface Note {
  id: string;
  document_id: string;
  segment_id: string | null;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface Highlight {
  id: string;
  document_id: string;
  segment_id: string;
  color: string;
  note: string | null;
  created_at: string;
}

export interface CreateNoteRequest {
  segment_id?: string | null;
  content: string;
}

export interface CreateHighlightRequest {
  segment_id: string;
  color?: string;
  note?: string | null;
}

export type ArtifactType =
  | "note"
  | "summary"
  | "drill_set"
  | "flashcards"
  | "driving_lecture"
  | "claim_map"
  | "concept_map"
  | "miss_list"
  | "study_guide"
  | "other";
export type ArtifactSourceMode = "whole_document" | "selected_segment" | "search_query" | "current_context";

export interface StudyArtifact {
  id: string;
  document_id: string;
  conversation_id?: string | null;
  type?: ArtifactType;
  artifact_type: ArtifactType;
  title: string | null;
  content?: string;
  content_markdown?: string;
  source_message_ids?: string[];
  source_mode?: ArtifactSourceMode;
  active_segment_id?: string | null;
  query?: string | null;
  context_segment_ids?: string[] | null;
  provider: string | null;
  model: string | null;
  exported_markdown_path?: string | null;
  obsidian_path?: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface ZaynContextTrace {
  router_intents: string[];
  included_context: Record<string, boolean>;
  document_context_count: number;
  recent_message_count: number;
  personal_context_used: boolean;
  learning_profile_id: LearningProfileId | string;
  tasks_included_count: number;
  weak_points_included_count: number;
  drill_items_included_count?: number;
  briefing_context_included: boolean;
  activity_context_included?: boolean;
  activity_events_included_count?: number;
  apple_calendar_events_count?: number;
  apple_reminders_count?: number;
  obsidian_search_results_count: number;
  obsidian_search_error?: boolean;
  proposed_actions_count: number;
  document_context_strategy?: "specific" | "section" | "whole_document" | "insufficient_coverage";
  document_context_reason?: string;
  document_coverage?: {
    page_count: number;
    parsed_page_count: number;
    coverage_percent: number;
    is_fully_parsed: boolean;
    import_mode: "normal" | "large_document";
    total_sections: number;
    parsed_sections_count: number;
  };
  section_summary_count?: number;
  supporting_segment_count?: number;
  low_information_context?: boolean;
}

export interface CreateArtifactRequest {
  conversation_id?: string | null;
  type: ArtifactType;
  title?: string | null;
  content_markdown: string;
  source_message_ids?: string[];
  metadata?: Record<string, unknown>;
}

export interface CreateArtifactResponse {
  status: string;
  artifact: StudyArtifact;
  obsidian_path: string | null;
}

export interface GenerateArtifactRequest {
  artifact_type: ArtifactType;
  source_mode: ArtifactSourceMode;
  active_segment_id?: string | null;
  query?: string | null;
  title?: string | null;
}

export interface ExportArtifactMarkdownResponse {
  status: string;
  artifact_id: string;
  markdown: string;
  suggested_filename: string;
  exported_path: string | null;
}

export interface ExportMarkdownResponse {
  status: string;
  document_id: string;
  markdown: string;
  suggested_filename: string;
  exported_path: string | null;
}

export interface WakeAudioDevice {
  index: number;
  name: string;
  hostapi: string;
  max_input_channels: number;
  default_samplerate: number;
  id: string;
  is_default_input?: boolean;
}

export interface WakeStatusResponse {
  wake_provider: string;
  local_wake_detection_enabled: boolean;
  providers?: Record<string, {
    status: string;
    ready: boolean;
    message: string;
    dependency_status?: Record<string, boolean>;
    audio_status?: string;
    audio_devices?: WakeAudioDevice[];
    model_configured?: boolean;
    runtime_models_configured?: boolean;
    model_label?: string;
    threshold?: number;
    listening?: boolean;
    last_detection_at?: string;
    last_error?: string;
  }>;
  porcupine: {
    access_key_configured: boolean;
    keyword_model_configured: boolean;
    keyword_model_label: string;
    sensitivity: number;
    ready?: boolean;
  };
  openwakeword?: {
    status: string;
    ready: boolean;
    dependency_status: Record<string, boolean>;
    audio_status: string;
    model_configured: boolean;
    runtime_models_configured: boolean;
    model_label: string;
    model_type: string;
    threshold: number;
    listening: boolean;
    last_detection_at: string;
    last_error: string;
    message: string;
    audio_devices: WakeAudioDevice[];
    current_score: number;
    max_score: number;
    detection_count: number;
    calibration_mode: boolean;
    cooldown_ms: number;
  };
  available_models: Array<{
    filename: string;
    label: string;
    model_type: string;
    size_bytes: number;
    updated_at: number;
  }>;
}

export interface LocalSettings {
  llm: {
    provider: string;
    base_url: string;
    model: string;
    api_key?: string;
    api_key_configured?: boolean;
  };
  docling: {
    python_path: string;
  };
  mistral_ocr: {
    api_key?: string;
    api_key_configured?: boolean;
    enabled: boolean;
    model: string;
  };
  knowledge_weaving: {
    enabled: boolean;
    deepseek_api_key?: string;
    deepseek_api_key_configured?: boolean;
    deepseek_base_url: string;
    deepseek_model: string;
    temperature: number;
    max_context_chars: number;
    auto_global_notes: boolean;
    require_preview: boolean;
  };
  model_roles?: Record<string, {
    provider: string;
    model: string;
  }>;
  learning_profiles: {
    default_learning_profile: LearningProfileId;
    deep_learning_path: string;
    academic_study_path: string;
  };
  personal_context: {
    enabled: boolean;
    working_with_salim_path: string;
  };
  apple_integrations: {
    include_calendar_in_briefing: boolean;
    include_reminders_in_briefing: boolean;
  };
  tts: {
    provider: "azure_speech" | "cartesia" | "chatterbox" | "none";
    azure_speech: {
      api_key?: string;
      api_key_configured?: boolean;
      region: string;
      voice: string;
      output_format: string;
    };
    cartesia: {
      api_key?: string;
      api_key_configured?: boolean;
      model_id: string;
      voice_id: string;
      pronunciation_dict_id?: string;
      output_format: string;
      encoding: string;
      sample_rate: number;
      speed: number;
      volume: number;
      api_version: string;
    };
    chatterbox: {
      enabled: boolean;
    };
  };
  voice_input: {
    voice_transcription_provider: "none" | "openai" | "cartesia" | "groq_future" | "local_whisper_future" | "custom_endpoint_future";
    openai_transcription_api_key?: string;
    openai_transcription_api_key_configured?: boolean;
    openai_transcription_model: "gpt-4o-transcribe" | "gpt-4o-mini-transcribe" | string;
    openai_transcription_prompt_enabled: boolean;
    cartesia: {
      api_key?: string;
      api_key_configured?: boolean;
      model_id: string;
      language: string;
    };
    voice_transcription_language: string;
    voice_transcription_max_duration_seconds: number;
    voice_transcription_store_audio: boolean;
    voice_transcription_show_provider_badge: boolean;
  };
  voice_presence?: {
    enabled: boolean;
    mode: "push_to_talk" | "conversation" | "in_app_wake" | "global";
    wake_provider: "manual_test" | "porcupine_web" | "openwakeword_local" | "openwakeword_future" | "sherpa_onnx_future";
    preferred_input_device_id?: string;
    preferred_input_device_label?: string;
    wake_phrase: string;
    greeting_style: "casual" | "minimal" | "warm" | "focused";
    spoken_acknowledgements_enabled: boolean;
    spoken_progress_enabled: boolean;
    spoken_feedback_enabled: boolean;
    followup_listening_enabled: boolean;
    transcript_preview_required: boolean;
    store_audio: boolean;
    store_transcript_previews: boolean;
    store_full_voice_transcripts: boolean;
    local_wake_detection_enabled: boolean;
    global_wake?: {
      enabled: boolean;
      pause_when_speaking: boolean;
      keep_app_alive_in_menu_bar: boolean;
      show_menu_bar_status: boolean;
      start_at_login: {
        enabled: boolean;
        launch_mode: "menu_bar_only" | "restore_window";
        requires_explicit_global_wake_for_listening: boolean;
      };
      no_command_buffering: boolean;
    };
    conversation_mode?: {
      enabled: boolean;
      default_mode: "single_turn" | "conversation";
      keep_listening_after_result: boolean;
      max_turns_per_session: number;
      idle_timeout_ms: number;
      followup_timeout_ms: number;
      require_transcript_preview: boolean;
      hands_free_read_only_enabled: boolean;
      hands_free_review_countdown_ms: number;
      hands_free_allowed_safety: ["read_only"];
      allow_read_only_auto_response: boolean;
      allow_voice_confirmations_for_writes: boolean;
      allow_external_actions_hands_free: boolean;
      allow_settings_changes_hands_free: boolean;
      turn_taking_enabled: boolean;
      followup_listen_after_speaking_ms: number;
      followup_idle_timeout_ms: number;
      thinking_silence_ms: number;
      pause_words_enabled: boolean;
      interruption_controls_enabled: boolean;
      barge_in_mode: "off" | "stop_button_only" | "planned";
      allow_true_barge_in: boolean;
      memory?: {
        keep_session_context_enabled: boolean;
        max_remembered_turns: number;
        clear_context_at_session_end: boolean;
        persistent_memory_enabled: boolean;
      };
      study_mode?: {
        enabled: boolean;
        default_difficulty: "easy" | "normal" | "hard";
        questions_per_session: number;
        speak_questions: boolean;
      };
    };
    porcupine?: {
      access_key?: string;
      access_key_configured: boolean;
      keyword_model_path: string;
      keyword_model_label: string;
      keyword_model_configured: boolean;
      sensitivity: number;
    };
    openwakeword?: {
      model_path?: string;
      model_label?: string;
      threshold?: number;
      cooldown_ms?: number;
      selected_input_device_id?: string;
      selected_input_device_label?: string;
      selected_input_device_index?: number;
    };
  };
  exports: {
    markdown_export_dir: string;
    obsidian_vault_path: string;
    obsidian_root_folder: string;
    write_to_obsidian: boolean;
    overwrite_existing: boolean;
    mirror_internal_to_obsidian?: boolean;
    mirror_conversations?: boolean;
    mirror_workspace_memory?: boolean;
    mirror_activity?: boolean;
    mirror_tasks?: boolean;
    mirror_learning_traces?: boolean;
    mirror_weaving_queue?: boolean;
  };
}

export interface ObsidianCleanupResponse {
  status: string;
  dry_run?: boolean;
  archive_root?: string;
  candidates?: string[];
  moved?: Array<{ from: string; to: string }>;
  message?: string;
}

export interface TestSettingsResponse {
  status: string;
  configured?: boolean;
  available?: boolean;
  path?: string;
  detail?: string;
  provider?: string;
  model?: string;
  response_time_ms?: number;
  message?: string;
  http_status?: number | null;
  provider_error?: string | null;
  hint?: string | null;
}

// --- Bookmark Types ---

export interface BookmarkFolder {
  id: string;
  name: string;
  color: string;
  sort_order: number;
  created_at: string;
  bookmark_count: number;
}

export interface Bookmark {
  id: string;
  document_id: string;
  document_filename: string | null;
  segment_id: string;
  block_id: string | null;
  page_number: number | null;
  text: string;
  note: string | null;
  folder_id: string | null;
  folder_name: string | null;
  folder_color: string | null;
  color: string | null;
  created_at: string;
}

export interface CreateBookmarkRequest {
  document_id: string;
  segment_id: string;
  text: string;
  block_id?: string | null;
  page_number?: number | null;
  note?: string | null;
  folder_id?: string | null;
  color?: string | null;
}

export interface UpdateBookmarkRequest {
  note?: string | null;
  folder_id?: string | null | "__keep__";
  color?: string | null;
}

export interface CreateBookmarkFolderRequest {
  name: string;
  color?: string;
}

export interface UpdateBookmarkFolderRequest {
  name?: string | null;
  color?: string | null;
}

// --- Project Types ---

export type ProjectInstructionMode = "generated" | "exact";
export type ProjectStatus = "active" | "archived";

export interface ProjectSourceSummary {
  document_id: string;
  title: string;
  original_filename: string;
  file_type: string;
  stored_source_path: string;
  source_type: string;
  page_count: number | null;
  parser: string | null;
  segment_count: number | null;
  detected_author: string;
  short_description: string;
  source_role: string;
  rough_topic: string;
  key_terms: string[];
  source_note_path: string;
  project_source_path: string;
  created_at: string;
  updated_at: string;
}

export type ProjectMemoryType =
  | "project_brief"
  | "current_understanding"
  | "distinction"
  | "claim"
  | "open_question"
  | "decision"
  | "source_role"
  | "term_to_track"
  | "concept_to_track"
  | "output_goal"
  | "user_preference"
  | "caution"
  | "todo";

export type ProjectMemoryStatus = "active" | "tentative" | "contradicted" | "outdated" | "archived";
export type ProjectMemoryConfidence = "high" | "medium" | "low";

export interface ProjectMemorySourceRef {
  document_id?: string | null;
  source_title?: string | null;
  page?: number | null;
  segment_ids: string[];
}

export interface ProjectMemoryObject {
  memory_id: string;
  project_id: string;
  type: ProjectMemoryType;
  content: string;
  status: ProjectMemoryStatus;
  confidence: ProjectMemoryConfidence;
  source: string;
  source_refs: ProjectMemorySourceRef[];
  conversation_id?: string | null;
  created_at: string;
  updated_at: string;
  last_used_at?: string | null;
}

export interface ProjectMemoryProposalItem {
  type: ProjectMemoryType;
  content: string;
  confidence: ProjectMemoryConfidence;
  status: ProjectMemoryStatus;
  reason: string;
  source_refs: ProjectMemorySourceRef[];
}

export interface ProjectMemoryProposal {
  proposal_id: string;
  project_id: string;
  conversation_id?: string | null;
  created_from: string;
  items: ProjectMemoryProposalItem[];
  status: "pending" | "accepted" | "rejected" | "partially_accepted" | "archived";
  generation_method: "heuristic" | "llm_refined";
  summary: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectMemoryResponse {
  status: string;
  project_id: string;
  memory: ProjectMemoryObject[];
}

export interface ProjectMemoryProposalsResponse {
  status: string;
  project_id: string;
  proposals: ProjectMemoryProposal[];
}

export interface ProjectMapPreviewResponse {
  status: string;
  project_id: string;
  markdown: string;
  warnings: string[];
}

export interface ProjectMapApplyResponse {
  status: string;
  project_id: string;
  project_map_path: string;
  absolute_path?: string | null;
}

export interface ProjectToolResponse {
  status: string;
  project_id: string;
  title: string;
  markdown: string;
  trace: Record<string, unknown>;
  research?: ProjectResearchResult;
}

export interface ProjectResearchSourceRef {
  source_id: string;
  source_title: string;
  role: string;
  document_id?: string | null;
  segment_id?: string | null;
  location?: string | null;
  snippet: string;
  relevance_score?: number;
  rank?: number;
  note?: string;
}

export interface ProjectResearchTension {
  title: string;
  description: string;
  sources_in_tension: ProjectResearchSourceRef[];
  why_it_matters: string;
  open_question: string;
}

export interface ProjectResearchResult {
  kind:
    | "project_summary"
    | "trace_term"
    | "relevant_sources"
    | "compare_sources"
    | "tensions"
    | string;
  project_id: string;
  project_title?: string;
  active_question?: string;
  source_count?: number;
  summary?: string;
  key_points?: string[];
  term?: string;
  total_hits?: number;
  hits?: ProjectResearchSourceRef[];
  query?: string;
  sources?: ProjectResearchSourceRef[];
  best_snippets?: ProjectResearchSourceRef[];
  why_relevant?: string[];
  topic?: string;
  sources_compared?: ProjectResearchSourceRef[];
  agreements?: string[];
  differences?: string[];
  tensions?: Array<ProjectResearchTension | string>;
  source_refs?: ProjectResearchSourceRef[];
  gaps?: string[];
  coverage_note?: string;
  next_actions?: string[];
}

export interface ProjectSynthesisPreviewResponse {
  status: string;
  project_id: string;
  title: string;
  destination_path: string;
  markdown: string;
  sources_used: ProjectSourceSummary[];
  warnings: string[];
  confidence: "low" | "medium" | "high";
  proposed_updates: Record<string, unknown>;
  source_refs?: ProjectResearchSourceRef[];
  body_preview?: string;
  requires_apply?: boolean;
}

export interface ProjectSynthesisApplyResponse {
  status: string;
  project_id: string;
  created_file?: string | null;
  updated_files: string[];
  already_exists: boolean;
  warnings: string[];
}

export interface ProjectContextPackResponse {
  status: string;
  project_id: string;
  context_pack: Record<string, unknown> | null;
  state: "missing" | "current" | "stale";
}

export interface ZaynProject {
  project_id: string;
  title: string;
  slug: string;
  description: string;
  purpose_raw: string;
  instructions_mode: ProjectInstructionMode;
  instructions: string;
  status: ProjectStatus;
  vault_path: string;
  project_note_path: string;
  instructions_path: string;
  sources_index_path: string;
  working_memory_path: string;
  project_map_path: string;
  context_pack_path: string;
  active_question: string;
  source_ids: string[];
  source_summaries: ProjectSourceSummary[];
  source_intake_summaries: ProjectSourceSummary[];
  created_at: string;
  updated_at: string;
}

export interface ProjectResponse {
  status: string;
  project: ZaynProject;
}

export interface ProjectListResponse {
  status: string;
  projects: ZaynProject[];
}

export interface ProjectInstructionsPreview {
  status: string;
  project_id: string;
  instructions: string;
  generated: boolean;
  provider: string;
  warning?: string | null;
}

/** Default filter settings, mirroring the backend defaults. */
export const DEFAULT_FILTER_SETTINGS: FilterSettings = {
  reading_area: {
    enabled: false,
    top_percent: 0,
    bottom_percent: 0,
    left_percent: 0,
    right_percent: 0,
    overlap_threshold: 0.5,
  },
  text_filters: {
    remove_round_brackets: false,
    remove_square_brackets: false,
    remove_curly_brackets: false,
    remove_urls: true,
    remove_citations: false,
    remove_repeated_whitespace: true,
    skip_empty_segments: true,
  },
  layout_filters: {
    skip_page_numbers: true,
    skip_repeated_headers_footers: true,
  },
};
