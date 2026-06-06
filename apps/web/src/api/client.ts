// Typed API client for the Zayn FastAPI backend.
// All backend calls go through here — components never call fetch() directly.

import type {
  Bookmark,
  BookmarkFolder,
  CreateBookmarkFolderRequest,
  CreateBookmarkRequest,
  UpdateBookmarkFolderRequest,
  UpdateBookmarkRequest,
  ApplyFiltersResponse,
  DocumentFiltersResponse,
  DocumentSummary,
  DocumentSectionsResponse,
  FilterSettings,
  HealthResponse,
  ImportDocumentResponse,
  ImportTextDocumentRequest,
  ParserChoice,
  OcrCropMargins,
  ParserStatusResponse,
  CloudParseEstimateResponse,
  DocumentAuditResponse,
  ReprocessDocumentResponse,
  SegmentsResponse,
  TextDocumentSourceResponse,
  SectionParseResponse,
  PrepareFullDocumentResponse,
  SegmentTtsResponse,
  MessageTtsResponse,
  AssistantStatusResponse,
  AskDocumentRequest,
  AskDocumentResponse,
  AskProjectRequest,
  AskProjectResponse,
  ReadingProgress,
  AssistantMessage,
  ConversationMessagesResponse,
  ProjectConversationMessagesResponse,
  ProjectConversationsResponse,
  ConversationSummaryResponse,
  ConversationsResponse,
  ZaynConversation,
  DocumentLearningProfileResponse,
  LearningProfileId,
  LearningProfilesStatusResponse,
  PersonalContextStatusResponse,
  Note,
  Highlight,
  CreateNoteRequest,
  CreateHighlightRequest,
  DocumentSearchResponse,
  StudyArtifact,
  CreateArtifactRequest,
  CreateArtifactResponse,
  GenerateArtifactRequest,
  ExportArtifactMarkdownResponse,
  LocalSettings,
  TestSettingsResponse,
  ExportMarkdownResponse,
  TtsBenchmarkRequest,
  TtsBenchmarkResponse,
  TtsStatusResponse,
  VoiceStatusResponse,
  VoiceTranscriptionResponse,
  WorkspaceMemoryResponse,
  DrillItemResponse,
  DrillStatus,
  LearningTrace,
  MasteryLevel,
  WeakPointResponse,
  WeakPointStatus,
  ActionResponse,
  ActionHistoryAppendResponse,
  ActionHistoryClearResponse,
  ActionHistoryResponse,
  ActionPermissionsResponse,
  ActivityResponse,
  AppleStatusResponse,
  AppleCalendarEvent,
  AppleReminder,
  ActionsResponse,
  ZaynActionHistoryRecord,
  ZaynActionPermissionSettings,
  LocalTaskKind,
  LocalTaskPriority,
  LocalTaskStatus,
  TaskResponse,
  TaskSummaryResponse,
  TasksResponse,
  ClearCompletedTasksResponse,
  ZaynActionType,
  MorningBriefingResponse,
  ModelRolesStatusResponse,
  GeneralAskResponse,
  ObsidianSearchResponse,
  ObsidianCleanupResponse,
  KnowledgeWeaveApplyMode,
  KnowledgeWeaveApplyResponse,
  KnowledgeWeaveHistoryResponse,
  WakeStatusResponse,
  WakeAudioDevice,
  KnowledgeWeavePreviewResponse,
  KnowledgeWeaveRequest,
  ProjectInstructionsPreview,
  ProjectListResponse,
  ProjectMapApplyResponse,
  ProjectMapPreviewResponse,
  ProjectMemoryProposal,
  ProjectMemoryProposalsResponse,
  ProjectMemoryResponse,
  ProjectResponse,
  ProjectContextPackResponse,
  ProjectSynthesisApplyResponse,
  ProjectSynthesisPreviewResponse,
  ProjectToolResponse,
  ZaynProject,
} from "../types";
import { invoke } from "@tauri-apps/api/core";
import { 
  enable as enableAutostart, 
  disable as disableAutostart, 
  isEnabled as isAutostartEnabled 
} from "@tauri-apps/plugin-autostart";

const API_BASE = "http://127.0.0.1:8765";

export async function showMainWindow(): Promise<void> {
  try {
    await invoke("show_main_window");
  } catch (err) {
    console.error("Failed to show main window", err);
  }
}

export async function hideMainWindow(): Promise<void> {
  try {
    await invoke("hide_main_window");
  } catch (err) {
    console.error("Failed to hide main window", err);
  }
}

export async function setGlobalWakeEnabled(enabled: boolean): Promise<void> {
  try {
    await invoke("set_global_wake_enabled", { enabled });
  } catch (err) {
    console.error("Failed to set global wake enabled", err);
  }
}

export async function enableStartAtLogin(_mode: "menu_bar_only" | "restore_window" = "menu_bar_only"): Promise<void> {
  try {
    // Note: Tauri v2 autostart plugin JS API doesn't support args yet.
    // We handle hidden launch via settings check in Rust setup if possible.
    await enableAutostart();
  } catch (err) {
    console.error("Failed to enable start at login", err);
  }
}

export async function disableStartAtLogin(): Promise<void> {
  try {
    await disableAutostart();
  } catch (err) {
    console.error("Failed to disable start at login", err);
  }
}

export async function isStartAtLoginEnabled(): Promise<boolean> {
  try {
    return await isAutostartEnabled();
  } catch (err) {
    console.error("Failed to check start at login status", err);
    return false;
  }
}

export class ApiError extends Error {
  detail: unknown;
  status: number;

  constructor(message: string, status: number, detail: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

function detailMessage(detail: unknown, fallback: string): string {
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object") {
    const data = detail as Record<string, unknown>;
    const message = typeof data.message === "string" ? data.message : fallback;
    const providerError =
      typeof data.provider_error === "string" && data.provider_error
        ? ` ${data.provider_error}`
        : "";
    const hint =
      typeof data.hint === "string" && data.hint ? ` ${data.hint}` : "";
    return `${message}${providerError}${hint}`.trim();
  }
  return fallback;
}

/** Perform a request and surface backend error details cleanly. */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, init);
  } catch {
    throw new Error(
      "Cannot reach the Zayn backend. Is it running?",
    );
  }

  if (!response.ok) {
    let detail: unknown = `Request failed (HTTP ${response.status}).`;
    try {
      const body = (await response.json()) as { detail?: unknown };
      if (body && body.detail !== undefined) detail = body.detail;
    } catch {
      // Response had no JSON body; keep the generic message.
    }
    throw new ApiError(
      detailMessage(detail, `Request failed (HTTP ${response.status}).`),
      response.status,
      detail,
    );
  }

  return (await response.json()) as T;
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/health");
}

export function listDocuments(): Promise<DocumentSummary[]> {
  return request<DocumentSummary[]>("/documents");
}

export function importDocument(
  file: File,
  parser: ParserChoice = "auto",
  projectId?: string | null,
): Promise<ImportDocumentResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("parser", parser);
  if (projectId) form.append("project_id", projectId);
  return request<ImportDocumentResponse>("/documents/import", {
    method: "POST",
    body: form,
  });
}

export function importTextDocument(
  payload: ImportTextDocumentRequest,
): Promise<ImportDocumentResponse> {
  return request<ImportDocumentResponse>("/documents/import-text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function listProjects(): Promise<ProjectListResponse> {
  return request<ProjectListResponse>("/projects");
}

export function createProject(payload: {
  title: string;
  description?: string;
}): Promise<ProjectResponse> {
  return request<ProjectResponse>("/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateProject(
  projectId: string,
  payload: Partial<{
    title: string;
    description: string;
    purpose_raw: string;
    status: "active" | "archived";
  }>,
): Promise<ProjectResponse> {
  return request<ProjectResponse>(`/projects/${encodeURIComponent(projectId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function archiveProject(projectId: string): Promise<ProjectResponse> {
  return request<ProjectResponse>(
    `/projects/${encodeURIComponent(projectId)}/archive`,
    { method: "PATCH" },
  );
}

export function linkProjectSource(
  projectId: string,
  documentId: string,
): Promise<ProjectResponse> {
  return request<ProjectResponse>(
    `/projects/${encodeURIComponent(projectId)}/sources`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ document_id: documentId }),
    },
  );
}

export function unlinkProjectSource(
  projectId: string,
  documentId: string,
): Promise<ProjectResponse> {
  return request<ProjectResponse>(
    `/projects/${encodeURIComponent(projectId)}/sources/${encodeURIComponent(documentId)}`,
    { method: "DELETE" },
  );
}

export function refreshProjectIntake(projectId: string): Promise<ProjectResponse> {
  return request<ProjectResponse>(
    `/projects/${encodeURIComponent(projectId)}/intake`,
    { method: "POST" },
  );
}

export function finalizeProject(projectId: string): Promise<{
  status: string;
  project: ZaynProject;
  paths: Record<string, string | null>;
}> {
  return request(`/projects/${encodeURIComponent(projectId)}/finalize`, {
    method: "POST",
  });
}

export function generateProjectInstructions(
  projectId: string,
  purposeRaw: string,
): Promise<ProjectInstructionsPreview> {
  return request<ProjectInstructionsPreview>(
    `/projects/${encodeURIComponent(projectId)}/instructions/generate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ purpose_raw: purposeRaw, mode: "generated" }),
    },
  );
}

export function saveProjectInstructions(
  projectId: string,
  payload: {
    instructions: string;
    purpose_raw: string;
    mode: "generated" | "exact";
  },
): Promise<ProjectResponse> {
  return request<ProjectResponse>(
    `/projects/${encodeURIComponent(projectId)}/instructions`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function listProjectConversations(projectId: string): Promise<ProjectConversationsResponse> {
  return request<ProjectConversationsResponse>(
    `/projects/${encodeURIComponent(projectId)}/conversations`,
  );
}

export function createProjectConversation(
  projectId: string,
  payload: { title?: string | null; active_document_id?: string | null } = {},
): Promise<{ status: string; conversation: ZaynConversation }> {
  return request<{ status: string; conversation: ZaynConversation }>(
    `/projects/${encodeURIComponent(projectId)}/conversations`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function getProjectConversationMessages(
  projectId: string,
  conversationId: string,
): Promise<ProjectConversationMessagesResponse> {
  return request<ProjectConversationMessagesResponse>(
    `/projects/${encodeURIComponent(projectId)}/conversations/${encodeURIComponent(conversationId)}/messages`,
  );
}

export function sendProjectConversationMessage(
  projectId: string,
  conversationId: string,
  payload: AskProjectRequest,
): Promise<AskProjectResponse> {
  return request<AskProjectResponse>(
    `/projects/${encodeURIComponent(projectId)}/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function deleteProjectConversation(
  projectId: string,
  conversationId: string,
): Promise<{ status: string; deleted: string }> {
  return request<{ status: string; deleted: string }>(
    `/projects/${encodeURIComponent(projectId)}/conversations/${encodeURIComponent(conversationId)}`,
    { method: "DELETE" },
  );
}

export function updateProjectActiveQuestion(
  projectId: string,
  activeQuestion: string,
): Promise<ProjectResponse> {
  return request<ProjectResponse>(
    `/projects/${encodeURIComponent(projectId)}/active-question`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active_question: activeQuestion }),
    },
  );
}

export function updateProjectSourceRole(
  projectId: string,
  documentId: string,
  sourceRole: string,
): Promise<ProjectResponse> {
  return request<ProjectResponse>(
    `/projects/${encodeURIComponent(projectId)}/sources/${encodeURIComponent(documentId)}/role`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source_role: sourceRole }),
    },
  );
}

export function getProjectMemory(projectId: string): Promise<ProjectMemoryResponse> {
  return request<ProjectMemoryResponse>(
    `/projects/${encodeURIComponent(projectId)}/memory`,
  );
}

export function listProjectMemoryProposals(
  projectId: string,
): Promise<ProjectMemoryProposalsResponse> {
  return request<ProjectMemoryProposalsResponse>(
    `/projects/${encodeURIComponent(projectId)}/memory/proposals`,
  );
}

export function proposeProjectMemoryFromConversation(
  projectId: string,
  conversationId: string,
): Promise<{ status: string; proposal: ProjectMemoryProposal }> {
  return request<{ status: string; proposal: ProjectMemoryProposal }>(
    `/projects/${encodeURIComponent(projectId)}/memory/proposals/from-conversation?conversation_id=${encodeURIComponent(conversationId)}`,
    { method: "POST" },
  );
}

export function acceptProjectMemoryProposal(
  projectId: string,
  proposalId: string,
): Promise<{ status: string }> {
  return request<{ status: string }>(
    `/projects/${encodeURIComponent(projectId)}/memory/proposals/${encodeURIComponent(proposalId)}/accept`,
    { method: "POST" },
  );
}

export function rejectProjectMemoryProposal(
  projectId: string,
  proposalId: string,
): Promise<{ status: string }> {
  return request<{ status: string }>(
    `/projects/${encodeURIComponent(projectId)}/memory/proposals/${encodeURIComponent(proposalId)}/reject`,
    { method: "POST" },
  );
}

export function previewProjectMap(
  projectId: string,
  focus = "",
): Promise<ProjectMapPreviewResponse> {
  return request<ProjectMapPreviewResponse>(
    `/projects/${encodeURIComponent(projectId)}/map/preview`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ focus }),
    },
  );
}

export function applyProjectMap(
  projectId: string,
  markdown: string,
): Promise<ProjectMapApplyResponse> {
  return request<ProjectMapApplyResponse>(
    `/projects/${encodeURIComponent(projectId)}/map/apply`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markdown }),
    },
  );
}

export function summarizeProjectState(projectId: string): Promise<ProjectToolResponse> {
  return request<ProjectToolResponse>(
    `/projects/${encodeURIComponent(projectId)}/tools/summarize-state`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) },
  );
}

export function traceProjectTerm(
  projectId: string,
  term: string,
): Promise<ProjectToolResponse> {
  return request<ProjectToolResponse>(
    `/projects/${encodeURIComponent(projectId)}/tools/trace-term`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ term }),
    },
  );
}

export function compareProjectSources(
  projectId: string,
  payload: { source_ids?: string[]; question?: string },
): Promise<ProjectToolResponse> {
  return request<ProjectToolResponse>(
    `/projects/${encodeURIComponent(projectId)}/tools/compare-sources`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function findRelevantProjectSources(
  projectId: string,
  payload: { source_ids?: string[]; question?: string; term?: string },
): Promise<ProjectToolResponse> {
  return request<ProjectToolResponse>(
    `/projects/${encodeURIComponent(projectId)}/tools/relevant-sources`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function findProjectTensions(
  projectId: string,
  payload: { source_ids?: string[]; question?: string },
): Promise<ProjectToolResponse> {
  return request<ProjectToolResponse>(
    `/projects/${encodeURIComponent(projectId)}/tools/find-tensions`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function previewProjectSynthesis(
  projectId: string,
  payload: { title_hint?: string; user_goal?: string; source_ids?: string[] },
): Promise<ProjectSynthesisPreviewResponse> {
  return request<ProjectSynthesisPreviewResponse>(
    `/projects/${encodeURIComponent(projectId)}/tools/create-synthesis-preview`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function applyProjectSynthesis(
  projectId: string,
  payload: { title: string; destination_path: string; markdown: string },
): Promise<ProjectSynthesisApplyResponse> {
  return request<ProjectSynthesisApplyResponse>(
    `/projects/${encodeURIComponent(projectId)}/tools/create-synthesis-apply`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function getProjectContextPack(projectId: string): Promise<ProjectContextPackResponse> {
  return request<ProjectContextPackResponse>(
    `/projects/${encodeURIComponent(projectId)}/context-pack`,
  );
}

export function rebuildProjectContextPack(projectId: string): Promise<ProjectContextPackResponse> {
  return request<ProjectContextPackResponse>(
    `/projects/${encodeURIComponent(projectId)}/context-pack/rebuild`,
    { method: "POST" },
  );
}

export function deleteDocument(documentId: string): Promise<{ status: string; document_id: string; deleted: boolean }> {
  return request<{ status: string; document_id: string; deleted: boolean }>(
    `/documents/${encodeURIComponent(documentId)}`,
    { method: "DELETE" },
  );
}

export function getTextDocumentSource(documentId: string): Promise<TextDocumentSourceResponse> {
  return request<TextDocumentSourceResponse>(
    `/documents/${encodeURIComponent(documentId)}/text`,
  );
}

export function updateTextDocumentSource(
  documentId: string,
  payload: ImportTextDocumentRequest,
): Promise<ImportDocumentResponse> {
  return request<ImportDocumentResponse>(
    `/documents/${encodeURIComponent(documentId)}/text`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function getDocumentSegments(
  documentId: string,
): Promise<SegmentsResponse> {
  return request<SegmentsResponse>(
    `/documents/${encodeURIComponent(documentId)}/segments`,
  );
}

export function listDocumentSections(documentId: string): Promise<DocumentSectionsResponse> {
  return request<DocumentSectionsResponse>(
    `/documents/${encodeURIComponent(documentId)}/sections`,
  );
}

export function getSectionSegments(
  documentId: string,
  sectionId: string,
): Promise<SegmentsResponse> {
  return request<SegmentsResponse>(
    `/documents/${encodeURIComponent(documentId)}/sections/${encodeURIComponent(sectionId)}/segments`,
  );
}

export function parseDocumentSection(
  documentId: string,
  sectionId: string,
  parser?: ParserChoice,
  confirmCloudCost = false,
  cropMargins?: OcrCropMargins,
): Promise<SectionParseResponse> {
  return request<SectionParseResponse>(
    `/documents/${encodeURIComponent(documentId)}/sections/${encodeURIComponent(sectionId)}/parse`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(parser ? { parser } : {}),
        ...(confirmCloudCost ? { confirm_cloud_cost: true } : {}),
        ...(cropMargins ? { crop_margins: cropMargins } : {}),
      }),
    },
  );
}

export function documentPagePreviewUrl(
  documentId: string,
  pageNumber: number,
  width = 1100,
): string {
  return `${API_BASE}/documents/${encodeURIComponent(documentId)}/preview/page/${pageNumber}?width=${width}`;
}

export function prepareFullDocument(
  documentId: string,
  parser: ParserChoice = "pymupdf",
): Promise<PrepareFullDocumentResponse> {
  return request<PrepareFullDocumentResponse>(
    `/documents/${encodeURIComponent(documentId)}/prepare-full`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ parser }),
    },
  );
}

export function estimateCloudParse(
  documentId: string,
  payload: { section_id?: string; scope?: "section" | "full_document" },
): Promise<CloudParseEstimateResponse> {
  return request<CloudParseEstimateResponse>(
    `/documents/${encodeURIComponent(documentId)}/cloud-parse/estimate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

/** Generate (or reuse cached) Zayn TTS audio for a single segment. */
export function generateSegmentTts(
  documentId: string,
  segmentId: string,
): Promise<SegmentTtsResponse> {
  return request<SegmentTtsResponse>(
    `/tts/segments/${encodeURIComponent(documentId)}/${encodeURIComponent(segmentId)}`,
    { method: "POST" },
  );
}

/** Generate (or reuse cached) Zayn TTS audio for a stored assistant message. */
export function generateMessageTts(
  documentId: string,
  conversationId: string,
  messageId: string,
): Promise<MessageTtsResponse> {
  return request<MessageTtsResponse>(
    `/tts/messages/${encodeURIComponent(documentId)}/${encodeURIComponent(conversationId)}/${encodeURIComponent(messageId)}`,
    { method: "POST" },
  );
}

export function getTtsStatus(): Promise<TtsStatusResponse> {
  return request<TtsStatusResponse>("/tts/status");
}

export function getModelRolesStatus(): Promise<ModelRolesStatusResponse> {
  return request<ModelRolesStatusResponse>("/settings/model-roles");
}

export function getVoiceStatus(): Promise<VoiceStatusResponse> {
  return request<VoiceStatusResponse>("/voice/status");
}

export function transcribeVoiceAudio(
  audioBlob: Blob,
  metadata: {
    source: string;
    surface: string;
    durationMs?: number | null;
    mimeType?: string | null;
    contextSnapshotSummary?: Record<string, unknown> | null;
  },
  options?: { signal?: AbortSignal },
): Promise<VoiceTranscriptionResponse> {
  const form = new FormData();
  const mimeType = metadata.mimeType || audioBlob.type || "audio/webm";
  form.append("audio", audioBlob, `push-to-talk.${mimeType.includes("wav") ? "wav" : "webm"}`);
  form.append("source", metadata.source);
  form.append("surface", metadata.surface);
  form.append("mime_type", mimeType);
  if (metadata.durationMs !== null && metadata.durationMs !== undefined) {
    form.append("duration_ms", String(Math.round(metadata.durationMs)));
  }
  if (metadata.contextSnapshotSummary) {
    form.append("context_json", JSON.stringify(metadata.contextSnapshotSummary));
  }
  return request<VoiceTranscriptionResponse>("/voice/transcribe", {
    method: "POST",
    body: form,
    signal: options?.signal,
  });
}

export function getWakeStatus(): Promise<WakeStatusResponse> {
  return request<WakeStatusResponse>("/voice/wake/status");
}

export function getOpenWakeWordStatus(): Promise<NonNullable<WakeStatusResponse["openwakeword"]>> {
  return request<NonNullable<WakeStatusResponse["openwakeword"]>>("/voice/wake/openwakeword/status");
}

export function startOpenWakeWordProvider(): Promise<{
  status: string;
  ready: boolean;
  listening?: boolean;
  message: string;
}> {
  return request("/voice/wake/openwakeword/start", { method: "POST" });
}

export function startOpenWakeWordCalibration(resetMetrics: boolean = true): Promise<{
  status: string;
  ready: boolean;
  listening?: boolean;
  message: string;
}> {
  return request(`/voice/wake/openwakeword/calibration/start?reset_metrics=${resetMetrics}`, { method: "POST" });
}

export function resetOpenWakeWordCalibration(): Promise<{ status: string }> {
  return request("/voice/wake/openwakeword/calibration/reset", { method: "POST" });
}

export function getOpenWakeWordDevices(): Promise<WakeAudioDevice[]> {
  return request<WakeAudioDevice[]>("/voice/wake/openwakeword/devices");
}

export function stopOpenWakeWordProvider(): Promise<{
  status: string;
  ready: boolean;
  listening?: boolean;
  message: string;
}> {
  return request("/voice/wake/openwakeword/stop", { method: "POST" });
}

export function pauseOpenWakeWordProvider(): Promise<{
  status: string;
  ready: boolean;
  listening?: boolean;
  message: string;
}> {
  return request("/voice/wake/openwakeword/pause", { method: "POST" });
}

export function resumeOpenWakeWordProvider(): Promise<{
  status: string;
  ready: boolean;
  listening?: boolean;
  message: string;
}> {
  return request("/voice/wake/openwakeword/resume", { method: "POST" });
}

export interface PorcupineCredentials {
  access_key: string;
  keyword_model_filename: string;
  sensitivity: number;
}

export function getPorcupineCredentials(): Promise<PorcupineCredentials> {
  return request<PorcupineCredentials>("/voice/wake/porcupine-credentials");
}

export interface OWWModelsResponse {
  runtime: Array<{
    filename: string;
    size_bytes: number;
    updated_at: number;
  }>;
  wake: Array<{
    filename: string;
    size_bytes: number;
    updated_at: number;
  }>;
}

export function listOWWModels(): Promise<OWWModelsResponse> {
  return request<OWWModelsResponse>("/voice/wake/openwakeword/models");
}

export function uploadOWWRuntimeModel(file: File): Promise<{ status: string; model: any }> {
  const form = new FormData();
  form.append("model_file", file);
  return request<{ status: string; model: any }>("/voice/wake/openwakeword/models/runtime", {
    method: "POST",
    body: form,
  });
}

export function uploadOWWWakeModel(file: File): Promise<{ status: string; model: any }> {
  const form = new FormData();
  form.append("model_file", file);
  return request<{ status: string; model: any }>("/voice/wake/openwakeword/models/wake", {
    method: "POST",
    body: form,
  });
}

export function deleteOWWModel(category: "oww_runtime" | "oww_wake", filename: string): Promise<{ status: string }> {
  return request<{ status: string }>(`/voice/wake/openwakeword/models/${category}/${encodeURIComponent(filename)}`, {
    method: "DELETE",
  });
}

export function updatePicovoiceKey(accessKey: string): Promise<{ status: string }> {
  const form = new FormData();
  form.append("access_key", accessKey);
  return request<{ status: string }>("/voice/wake/picovoice-key", {
    method: "POST",
    body: form,
  });
}

export function deletePicovoiceKey(): Promise<{ status: string }> {
  return request<{ status: string }>("/voice/wake/picovoice-key", {
    method: "DELETE",
  });
}

export function uploadKeywordModel(file: File): Promise<{ status: string; model: any }> {
  const form = new FormData();
  form.append("model_file", file);
  return request<{ status: string; model: any }>("/voice/wake/keyword-model", {
    method: "POST",
    body: form,
  });
}

export function deleteKeywordModel(): Promise<{ status: string }> {
  return request<{ status: string }>("/voice/wake/keyword-model", {
    method: "DELETE",
  });
}

export function getKeywordModelUrl(filename: string): string {
  // Use current API base URL
  return `${window.location.origin}/voice/wake/keyword-model/${encodeURIComponent(filename)}`;
}

export function runTtsBenchmark(
  payload: Partial<TtsBenchmarkRequest> = {},
): Promise<TtsBenchmarkResponse> {
  return request<TtsBenchmarkResponse>("/tts/benchmark", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
    text: "Zayn voice check.",
      language: "en",
      provider: "azure_speech",
      voice_profile: "zayn",
      ...payload,
    }),
  });
}

export function previewKnowledgeWeave(
  payload: KnowledgeWeaveRequest,
): Promise<KnowledgeWeavePreviewResponse> {
  return request<KnowledgeWeavePreviewResponse>("/knowledge-weaving/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function applyKnowledgeWeave(
  planId: string,
  applyMode: KnowledgeWeaveApplyMode,
  options: { missingLinkActions?: Record<string, string>; confirmOverwrite?: boolean } = {},
): Promise<KnowledgeWeaveApplyResponse> {
  return request<KnowledgeWeaveApplyResponse>("/knowledge-weaving/apply", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      plan_id: planId,
      apply_mode: applyMode,
      missing_link_actions: options.missingLinkActions ?? {},
      confirm_overwrite: options.confirmOverwrite ?? false,
    }),
  });
}

export function getKnowledgeWeaveHistory(limit = 20): Promise<KnowledgeWeaveHistoryResponse> {
  return request<KnowledgeWeaveHistoryResponse>(`/knowledge-weaving/history?limit=${encodeURIComponent(String(limit))}`);
}

export function testKnowledgeWeavingSettings(): Promise<TestSettingsResponse> {
  return request<TestSettingsResponse>("/settings/test-knowledge-weaving", {
    method: "POST",
  });
}

export function cleanupGeneratedObsidian(
  dryRun = true,
): Promise<ObsidianCleanupResponse> {
  return request<ObsidianCleanupResponse>("/settings/obsidian/cleanup-generated", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dry_run: dryRun }),
  });
}

/** Get a document's saved filter settings (or the defaults). */
export function getDocumentFilters(
  documentId: string,
): Promise<DocumentFiltersResponse> {
  return request<DocumentFiltersResponse>(
    `/documents/${encodeURIComponent(documentId)}/filters`,
  );
}

/** Apply filter settings to a document; returns the filtered reading stream. */
export function applyDocumentFilters(
  documentId: string,
  settings: FilterSettings,
): Promise<ApplyFiltersResponse> {
  return request<ApplyFiltersResponse>(
    `/documents/${encodeURIComponent(documentId)}/filters`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    },
  );
}

export function getParserStatus(): Promise<ParserStatusResponse> {
  return request<ParserStatusResponse>("/parsers/status");
}

export function setupDoclingWorker(): Promise<ParserStatusResponse> {
  return request<ParserStatusResponse>("/parsers/docling/setup", {
    method: "POST",
  });
}

export function getDocumentAudit(documentId: string): Promise<DocumentAuditResponse> {
  return request<DocumentAuditResponse>(
    `/documents/${encodeURIComponent(documentId)}/audit`
  );
}

export function reprocessDocument(
  documentId: string,
  parser: ParserChoice
): Promise<ReprocessDocumentResponse> {
  return request<ReprocessDocumentResponse>(
    `/documents/${encodeURIComponent(documentId)}/reprocess`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ parser }),
    }
  );
}

export function getAssistantStatus(): Promise<AssistantStatusResponse> {
  return request<AssistantStatusResponse>("/assistant/status");
}

export function askGeneralAssistant(question: string): Promise<GeneralAskResponse> {
  return request<GeneralAskResponse>("/assistant/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
}

export function getLearningProfilesStatus(): Promise<LearningProfilesStatusResponse> {
  return request<LearningProfilesStatusResponse>("/assistant/learning-profiles/status");
}

export function getPersonalContextStatus(): Promise<PersonalContextStatusResponse> {
  return request<PersonalContextStatusResponse>("/assistant/personal-context/status");
}

export function updatePersonalContextSettings(payload: {
  enabled?: boolean;
  working_with_salim_path?: string;
}): Promise<PersonalContextStatusResponse> {
  return request<PersonalContextStatusResponse>("/assistant/personal-context/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateLearningProfilesSettings(payload: {
  default_learning_profile?: LearningProfileId;
  deep_learning_path?: string;
  academic_study_path?: string;
}): Promise<LearningProfilesStatusResponse> {
  return request<LearningProfilesStatusResponse>("/assistant/learning-profiles/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function getDocumentLearningProfile(
  documentId: string,
): Promise<DocumentLearningProfileResponse> {
  return request<DocumentLearningProfileResponse>(
    `/documents/${encodeURIComponent(documentId)}/learning-profile`,
  );
}

export function updateDocumentLearningProfile(
  documentId: string,
  learningProfile: LearningProfileId,
): Promise<DocumentLearningProfileResponse> {
  return request<DocumentLearningProfileResponse>(
    `/documents/${encodeURIComponent(documentId)}/learning-profile`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ learning_profile: learningProfile }),
    },
  );
}

export function askDocument(
  documentId: string,
  payload: AskDocumentRequest
): Promise<AskDocumentResponse> {
  return request<AskDocumentResponse>(
    `/documents/${encodeURIComponent(documentId)}/ask`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}

export function listConversations(documentId: string): Promise<ConversationsResponse> {
  return request<ConversationsResponse>(
    `/documents/${encodeURIComponent(documentId)}/conversations`,
  );
}

export function createConversation(
  documentId: string,
  title?: string,
): Promise<{ status: string; conversation: ZaynConversation }> {
  return request<{ status: string; conversation: ZaynConversation }>(
    `/documents/${encodeURIComponent(documentId)}/conversations`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    },
  );
}

export function updateConversation(
  documentId: string,
  conversationId: string,
  payload: { title?: string },
): Promise<{ status: string; conversation: ZaynConversation }> {
  return request<{ status: string; conversation: ZaynConversation }>(
    `/documents/${encodeURIComponent(documentId)}/conversations/${encodeURIComponent(conversationId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function deleteConversation(
  documentId: string,
  conversationId: string,
): Promise<{ status: string; deleted: string }> {
  return request<{ status: string; deleted: string }>(
    `/documents/${encodeURIComponent(documentId)}/conversations/${encodeURIComponent(conversationId)}`,
    { method: "DELETE" },
  );
}

export function getConversationMessages(
  documentId: string,
  conversationId: string,
): Promise<ConversationMessagesResponse> {
  return request<ConversationMessagesResponse>(
    `/documents/${encodeURIComponent(documentId)}/conversations/${encodeURIComponent(conversationId)}/messages`,
  );
}

export function getConversationSummary(
  documentId: string,
  conversationId: string,
): Promise<ConversationSummaryResponse> {
  return request<ConversationSummaryResponse>(
    `/documents/${encodeURIComponent(documentId)}/conversations/${encodeURIComponent(conversationId)}/summary`,
  );
}

export function refreshConversationSummary(
  documentId: string,
  conversationId: string,
): Promise<ConversationSummaryResponse> {
  return request<ConversationSummaryResponse>(
    `/documents/${encodeURIComponent(documentId)}/conversations/${encodeURIComponent(conversationId)}/summary`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ force: true }),
    },
  );
}

export function getWorkspaceMemory(documentId: string): Promise<WorkspaceMemoryResponse> {
  return request<WorkspaceMemoryResponse>(
    `/documents/${encodeURIComponent(documentId)}/workspace-memory`,
  );
}

export function refreshWorkspaceMemory(documentId: string): Promise<{ status: string; memory: WorkspaceMemoryResponse }> {
  return request<{ status: string; memory: WorkspaceMemoryResponse }>(
    `/documents/${encodeURIComponent(documentId)}/workspace-memory/refresh`,
    { method: "POST" },
  );
}

export function getLearningTrace(documentId: string): Promise<LearningTrace> {
  return request<LearningTrace>(`/documents/${encodeURIComponent(documentId)}/learning-traces`);
}

export function createWeakPoint(documentId: string, payload: {
  title: string;
  description?: string;
  status?: WeakPointStatus;
  source_conversation_id?: string | null;
  source_message_ids?: string[];
  source_segment_ids?: string[];
  learning_profile?: string | null;
  mastery?: MasteryLevel;
  tags?: string[];
}): Promise<WeakPointResponse> {
  return request<WeakPointResponse>(`/documents/${encodeURIComponent(documentId)}/weak-points`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateWeakPoint(documentId: string, weakPointId: string, payload: Partial<{
  title: string;
  description: string;
  status: WeakPointStatus;
  mastery: MasteryLevel;
  tags: string[];
  last_reviewed_at: string | null;
}>): Promise<WeakPointResponse> {
  return request<WeakPointResponse>(
    `/documents/${encodeURIComponent(documentId)}/weak-points/${encodeURIComponent(weakPointId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function deleteWeakPoint(documentId: string, weakPointId: string): Promise<{ status: string; trace: LearningTrace }> {
  return request<{ status: string; trace: LearningTrace }>(
    `/documents/${encodeURIComponent(documentId)}/weak-points/${encodeURIComponent(weakPointId)}`,
    { method: "DELETE" },
  );
}

export function createDrillItem(documentId: string, payload: {
  weak_point_id?: string | null;
  question: string;
  expected_answer?: string;
  status?: DrillStatus;
}): Promise<DrillItemResponse> {
  return request<DrillItemResponse>(`/documents/${encodeURIComponent(documentId)}/drill-items`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateDrillItem(documentId: string, drillItemId: string, payload: Partial<{
  question: string;
  expected_answer: string;
  status: DrillStatus;
  last_answer: string | null;
  last_feedback: string | null;
}>): Promise<DrillItemResponse> {
  return request<DrillItemResponse>(
    `/documents/${encodeURIComponent(documentId)}/drill-items/${encodeURIComponent(drillItemId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function deleteDrillItem(documentId: string, drillItemId: string): Promise<{ status: string; trace: LearningTrace }> {
  return request<{ status: string; trace: LearningTrace }>(
    `/documents/${encodeURIComponent(documentId)}/drill-items/${encodeURIComponent(drillItemId)}`,
    { method: "DELETE" },
  );
}

export function generateDrillFromWeakPoint(documentId: string, weakPointId: string): Promise<DrillItemResponse> {
  return request<DrillItemResponse>(
    `/documents/${encodeURIComponent(documentId)}/weak-points/${encodeURIComponent(weakPointId)}/generate-drill`,
    { method: "POST" },
  );
}

export function listTasks(params: {
  status?: LocalTaskStatus;
  document_id?: string;
  open_only?: boolean;
  kind?: LocalTaskKind;
} = {}): Promise<TasksResponse> {
  const url = new URL(`${API_BASE}/tasks`);
  if (params.status) url.searchParams.append("status", params.status);
  if (params.document_id) url.searchParams.append("document_id", params.document_id);
  if (params.open_only !== undefined) url.searchParams.append("open_only", String(params.open_only));
  if (params.kind) url.searchParams.append("kind", params.kind);
  return request<TasksResponse>(`${url.pathname}${url.search}`);
}

export function getTaskSummary(): Promise<TaskSummaryResponse> {
  return request<TaskSummaryResponse>("/tasks/summary");
}

export function createTask(payload: {
  title: string;
  description?: string;
  kind?: LocalTaskKind;
  status?: LocalTaskStatus;
  priority?: LocalTaskPriority;
  due_date?: string | null;
  reminder_at?: string | null;
  document_id?: string | null;
  conversation_id?: string | null;
  source_message_ids?: string[];
  tags?: string[];
  metadata?: Record<string, unknown>;
  mirror_to_obsidian?: boolean;
}): Promise<TaskResponse> {
  return request<TaskResponse>("/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateTask(taskId: string, payload: Partial<{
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
  metadata: Record<string, unknown>;
  mirror_to_obsidian: boolean;
}>): Promise<TaskResponse> {
  return request<TaskResponse>(`/tasks/${encodeURIComponent(taskId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function completeTask(taskId: string): Promise<TaskResponse> {
  return request<TaskResponse>(`/tasks/${encodeURIComponent(taskId)}/complete`, {
    method: "POST",
  });
}

export function reopenTask(taskId: string): Promise<TaskResponse> {
  return request<TaskResponse>(`/tasks/${encodeURIComponent(taskId)}/reopen`, {
    method: "POST",
  });
}

export function clearCompletedTasks(): Promise<ClearCompletedTasksResponse> {
  return request<ClearCompletedTasksResponse>("/tasks/clear-completed", {
    method: "POST",
  });
}

export function deleteTask(taskId: string): Promise<{ status: string; deleted: string }> {
  return request<{ status: string; deleted: string }>(
    `/tasks/${encodeURIComponent(taskId)}`,
    { method: "DELETE" },
  );
}

export function proposeAction(payload: {
  type: ZaynActionType;
  title: string;
  description?: string;
  payload?: Record<string, unknown>;
  source?: Record<string, unknown>;
  requires_confirmation?: boolean;
}): Promise<ActionResponse> {
  return request<ActionResponse>("/actions/propose", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function listActions(params: { status?: string; document_id?: string } = {}): Promise<ActionsResponse> {
  const url = new URL(`${API_BASE}/actions`);
  if (params.status) url.searchParams.append("status", params.status);
  if (params.document_id) url.searchParams.append("document_id", params.document_id);
  return request<ActionsResponse>(`${url.pathname}${url.search}`);
}

export function getActionHistory(limit = 50): Promise<ActionHistoryResponse> {
  return request<ActionHistoryResponse>(`/actions/history?limit=${encodeURIComponent(String(limit))}`);
}

export function recordActionHistory(
  payload: ZaynActionHistoryRecord,
): Promise<ActionHistoryAppendResponse> {
  return request<ActionHistoryAppendResponse>("/actions/history", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function clearActionHistory(): Promise<ActionHistoryClearResponse> {
  return request<ActionHistoryClearResponse>("/actions/history", {
    method: "DELETE",
  });
}

export function getActionPermissions(): Promise<ActionPermissionsResponse> {
  return request<ActionPermissionsResponse>("/actions/permissions");
}

export function updateActionPermissions(
  payload: Partial<ZaynActionPermissionSettings>,
): Promise<ActionPermissionsResponse> {
  return request<ActionPermissionsResponse>("/actions/permissions", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function confirmAction(actionId: string): Promise<ActionResponse> {
  return request<ActionResponse>(`/actions/${encodeURIComponent(actionId)}/confirm`, {
    method: "POST",
  });
}

export function updateAction(actionId: string, payload: Partial<{
  title: string;
  description: string;
  payload: Record<string, unknown>;
  source: Record<string, unknown>;
}>): Promise<ActionResponse> {
  return request<ActionResponse>(`/actions/${encodeURIComponent(actionId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function cancelAction(actionId: string): Promise<ActionResponse> {
  return request<ActionResponse>(`/actions/${encodeURIComponent(actionId)}/cancel`, {
    method: "POST",
  });
}

export function listActivity(params: { type?: string; document_id?: string; limit?: number } = {}): Promise<ActivityResponse> {
  const url = new URL(`${API_BASE}/activity`);
  if (params.type) url.searchParams.append("type", params.type);
  if (params.document_id) url.searchParams.append("document_id", params.document_id);
  if (params.limit) url.searchParams.append("limit", String(params.limit));
  return request<ActivityResponse>(`${url.pathname}${url.search}`);
}

export function getAppleStatus(): Promise<AppleStatusResponse> {
  return request<AppleStatusResponse>("/integrations/apple/status");
}

export function getAppleCalendarEvents(start: string, end: string): Promise<{ status: string; events: AppleCalendarEvent[] }> {
  const url = new URL(`${API_BASE}/integrations/apple/calendar/events`);
  url.searchParams.append("start", start);
  url.searchParams.append("end", end);
  return request<{ status: string; events: AppleCalendarEvent[] }>(`${url.pathname}${url.search}`);
}

export function getAppleReminders(params: { open_only?: boolean; due_today?: boolean; list_name?: string } = {}): Promise<{ status: string; reminders: AppleReminder[] }> {
  const url = new URL(`${API_BASE}/integrations/apple/reminders`);
  if (params.open_only !== undefined) url.searchParams.append("open_only", String(params.open_only));
  if (params.due_today !== undefined) url.searchParams.append("due_today", String(params.due_today));
  if (params.list_name) url.searchParams.append("list_name", params.list_name);
  return request<{ status: string; reminders: AppleReminder[] }>(`${url.pathname}${url.search}`);
}

export function getTodayBriefing(): Promise<MorningBriefingResponse> {
  return request<MorningBriefingResponse>("/briefing/today");
}

export function saveTodayBriefing(): Promise<{
  status: string;
  briefing: MorningBriefingResponse;
  obsidian_path: string;
}> {
  return request<{
    status: string;
    briefing: MorningBriefingResponse;
    obsidian_path: string;
  }>("/briefing/today/save", { method: "POST" });
}

export function searchObsidian(query: string, limit: number = 10): Promise<ObsidianSearchResponse> {
  const url = new URL(`${API_BASE}/obsidian/search`);
  url.searchParams.append("q", query);
  url.searchParams.append("limit", String(limit));
  return request<ObsidianSearchResponse>(`${url.pathname}${url.search}`);
}

export function sendConversationMessage(
  documentId: string,
  conversationId: string,
  payload: AskDocumentRequest,
): Promise<AskDocumentResponse> {
  return request<AskDocumentResponse>(
    `/documents/${encodeURIComponent(documentId)}/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function searchDocumentSegments(
  documentId: string,
  query: string,
  limit: number = 10
): Promise<DocumentSearchResponse> {
  const url = new URL(`${API_BASE}/documents/${encodeURIComponent(documentId)}/search`);
  url.searchParams.append("q", query);
  url.searchParams.append("limit", limit.toString());
  
  return fetch(url.toString())
    .then(async res => {
      if (!res.ok) {
        let detail = `Search failed (${res.status})`;
        try {
          const body = await res.json();
          if (body && typeof body.detail === "string") detail = body.detail;
        } catch {}
        throw new Error(detail);
      }
      return res.json() as Promise<DocumentSearchResponse>;
    });
}

// --- Settings ---

export function getSettings(): Promise<LocalSettings> {
  return request<LocalSettings>("/settings");
}

export function updateSettings(settings: Partial<LocalSettings>): Promise<LocalSettings> {
  return request<LocalSettings>("/settings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });
}

export function testLlmSettings(): Promise<TestSettingsResponse> {
  return request<TestSettingsResponse>("/settings/test-llm", { method: "POST" });
}

export function testDoclingSettings(): Promise<TestSettingsResponse> {
  return request<TestSettingsResponse>("/settings/test-docling", { method: "POST" });
}

export function testMistralOcrSettings(): Promise<TestSettingsResponse> {
  return request<TestSettingsResponse>("/settings/test-mistral-ocr", { method: "POST" });
}

export function testExportPath(): Promise<TestSettingsResponse> {
  return request<TestSettingsResponse>("/settings/test-export-path", { method: "POST" });
}

export function exportNotesMarkdown(documentId: string, writeToFile: boolean = false): Promise<ExportMarkdownResponse> {
  return request<ExportMarkdownResponse>(`/documents/${encodeURIComponent(documentId)}/notes/export-markdown`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ write_to_file: writeToFile }),
  });
}

export function exportHighlightsMarkdown(documentId: string, writeToFile: boolean = false): Promise<ExportMarkdownResponse> {
  return request<ExportMarkdownResponse>(`/documents/${encodeURIComponent(documentId)}/highlights/export-markdown`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ write_to_file: writeToFile }),
  });
}

export function getProgress(documentId: string): Promise<ReadingProgress> {
  return request<ReadingProgress>(`/documents/${encodeURIComponent(documentId)}/progress`);
}

export function saveProgress(documentId: string, payload: Partial<ReadingProgress>): Promise<ReadingProgress> {
  return request<ReadingProgress>(`/documents/${encodeURIComponent(documentId)}/progress`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function getAssistantMessages(documentId: string): Promise<AssistantMessage[]> {
  return request<AssistantMessage[]>(`/documents/${encodeURIComponent(documentId)}/assistant/messages`);
}

export function getNotes(documentId: string): Promise<Note[]> {
  return request<Note[]>(`/documents/${encodeURIComponent(documentId)}/notes`);
}

export function createNote(documentId: string, payload: CreateNoteRequest): Promise<Note> {
  return request<Note>(`/documents/${encodeURIComponent(documentId)}/notes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateNote(documentId: string, noteId: string, payload: { content: string }): Promise<Note> {
  return request<Note>(`/documents/${encodeURIComponent(documentId)}/notes/${encodeURIComponent(noteId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteNote(documentId: string, noteId: string): Promise<{ status: string }> {
  return request<{ status: string }>(`/documents/${encodeURIComponent(documentId)}/notes/${encodeURIComponent(noteId)}`, {
    method: "DELETE",
  });
}

export function getHighlights(documentId: string): Promise<Highlight[]> {
  return request<Highlight[]>(`/documents/${encodeURIComponent(documentId)}/highlights`);
}

export function createHighlight(documentId: string, payload: CreateHighlightRequest): Promise<Highlight> {
  return request<Highlight>(`/documents/${encodeURIComponent(documentId)}/highlights`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteHighlight(documentId: string, highlightId: string): Promise<{ status: string }> {
  return request<{ status: string }>(`/documents/${encodeURIComponent(documentId)}/highlights/${encodeURIComponent(highlightId)}`, {
    method: "DELETE",
  });
}

// --- Study Artifacts ---

export function listStudyArtifacts(documentId: string): Promise<StudyArtifact[]> {
  return request<StudyArtifact[]>(`/documents/${encodeURIComponent(documentId)}/artifacts`);
}

export function createArtifactFromConversation(
  documentId: string,
  payload: CreateArtifactRequest,
): Promise<CreateArtifactResponse> {
  return request<CreateArtifactResponse>(`/documents/${encodeURIComponent(documentId)}/artifacts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function generateStudyArtifact(documentId: string, payload: GenerateArtifactRequest): Promise<StudyArtifact> {
  return request<StudyArtifact>(`/documents/${encodeURIComponent(documentId)}/artifacts/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteStudyArtifact(documentId: string, artifactId: string): Promise<{ status: string }> {
  return request<{ status: string }>(`/documents/${encodeURIComponent(documentId)}/artifacts/${encodeURIComponent(artifactId)}`, {
    method: "DELETE",
  });
}

export function getStudyArtifactMarkdown(documentId: string, artifactId: string): Promise<ExportArtifactMarkdownResponse> {
  return request<ExportArtifactMarkdownResponse>(`/documents/${encodeURIComponent(documentId)}/artifacts/${encodeURIComponent(artifactId)}/markdown`);
}

export function exportStudyArtifactMarkdown(documentId: string, artifactId: string, writeToFile: boolean = false): Promise<ExportArtifactMarkdownResponse> {
  return request<ExportArtifactMarkdownResponse>(`/documents/${encodeURIComponent(documentId)}/artifacts/${encodeURIComponent(artifactId)}/export-markdown`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ write_to_file: writeToFile }),
  });
}

// --- Bookmarks ---

export function listBookmarkFolders(): Promise<BookmarkFolder[]> {
  return request<BookmarkFolder[]>("/bookmark-folders");
}

export function createBookmarkFolder(payload: CreateBookmarkFolderRequest): Promise<BookmarkFolder> {
  return request<BookmarkFolder>("/bookmark-folders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateBookmarkFolder(folderId: string, payload: UpdateBookmarkFolderRequest): Promise<BookmarkFolder> {
  return request<BookmarkFolder>(`/bookmark-folders/${encodeURIComponent(folderId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteBookmarkFolder(folderId: string): Promise<void> {
  return request<void>(`/bookmark-folders/${encodeURIComponent(folderId)}`, {
    method: "DELETE",
  });
}

export function listBookmarks(params: { document_id?: string; folder_id?: string } = {}): Promise<Bookmark[]> {
  const url = new URL(`${API_BASE}/bookmarks`);
  if (params.document_id) url.searchParams.append("document_id", params.document_id);
  if (params.folder_id) url.searchParams.append("folder_id", params.folder_id);
  return request<Bookmark[]>(`${url.pathname}${url.search}`);
}

export function getBookmark(bookmarkId: string): Promise<Bookmark> {
  return request<Bookmark>(`/bookmarks/${encodeURIComponent(bookmarkId)}`);
}

export function createBookmark(payload: CreateBookmarkRequest): Promise<Bookmark> {
  return request<Bookmark>("/bookmarks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateBookmark(bookmarkId: string, payload: UpdateBookmarkRequest): Promise<Bookmark> {
  return request<Bookmark>(`/bookmarks/${encodeURIComponent(bookmarkId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteBookmark(bookmarkId: string): Promise<void> {
  return request<void>(`/bookmarks/${encodeURIComponent(bookmarkId)}`, {
    method: "DELETE",
  });
}

export function checkSegmentBookmark(documentId: string, segmentId: string): Promise<{ bookmark: Bookmark | null }> {
  const url = new URL(`${API_BASE}/bookmarks/segment-check`);
  url.searchParams.append("document_id", documentId);
  url.searchParams.append("segment_id", segmentId);
  return request<{ bookmark: Bookmark | null }>(`${url.pathname}${url.search}`);
}
