import type { AssistantStatusResponse, DocumentSummary, ReaderSelection, ZaynProject } from "../types";
import type { PlaybackController } from "../usePlayback";
import type { ActiveSurface, ContextSnapshot } from "./actionTypes";
import type { ConversationMemory } from "../voice/conversationModeTypes";

function playbackLabel(playback: PlaybackController): string {
  if (playback.isGeneratingAudio) return "preparing audio";
  if (playback.isPlaying) return "reading aloud";
  if (playback.isPaused) return "paused";
  if (playback.activeSegmentId) return "segment selected";
  return "idle";
}

function assistantProviderLabel(status: AssistantStatusResponse | null): string | null {
  if (!status) return null;
  if (!status.configured) return "assistant provider not configured";
  return status.provider_label ?? status.provider ?? "assistant configured";
}

export function createContextSnapshot(input: {
  activeSurface: ActiveSurface;
  document: DocumentSummary | null;
  selectedContext: ReaderSelection | null;
  activeSegmentId: string | null;
  activeSegmentText?: string | null;
  activeSegmentIndex?: number | null;
  activeProject: ZaynProject | null;
  activeProjectMemoryStatus?: string | null;
  activeProjectMapStatus?: string | null;
  obsidianVaultStatus?: string | null;
  playback: PlaybackController;
  assistantStatus: AssistantStatusResponse | null;
  obsidianEnabled?: boolean | null;
  conversationMemory?: ConversationMemory | null;
  taskContext?: {
    openTaskCount?: number | null;
    dueTodayTaskCount?: number | null;
    overdueTaskCount?: number | null;
    nextTaskTitle?: string | null;
  };
}): ContextSnapshot {
  return {
    activeSurface: input.activeSurface,
    activeDocumentId: input.document?.document_id ?? null,
    activeDocumentTitle: input.document?.original_filename ?? null,
    activeDocumentKind: input.document?.source_kind ?? null,
    activeDocumentSegmentCount: input.document?.segment_count ?? null,
    selectedPassageText: input.selectedContext?.text ?? null,
    selectedPassageLabel: input.selectedContext?.source_label ?? null,
    selectedPassageSource: input.selectedContext?.document_id ?? null,
    selectedPassageCharCount: input.selectedContext?.char_count ?? null,
    selectionTimestamp: input.selectedContext ? new Date().toISOString() : null,
    hasUsableSelection: Boolean(input.selectedContext?.text),
    hasActiveDocument: Boolean(input.document),
    hasReadableText: Boolean(input.selectedContext?.text || input.activeSegmentId),
    activeSegmentId: input.activeSegmentId,
    activeSegmentText: input.activeSegmentText ?? null,
    activeSegmentIndex: input.activeSegmentIndex ?? null,
    activeProjectId: input.activeProject?.project_id ?? null,
    activeProjectTitle: input.activeProject?.title ?? null,
    activeProjectDescription: input.activeProject?.description ?? null,
    activeQuestion: input.activeProject?.active_question ?? null,
    activeSourceId: null, // Will be filled dynamically if a single source is focused
    activeSourceTitle:
      input.selectedContext?.source_label ??
      input.document?.original_filename ??
      null,
    activeSourceRole: null,
    sourceCount: input.activeProject?.source_ids?.length ?? 0,
    hasSources: (input.activeProject?.source_ids?.length ?? 0) > 0,
    hasActiveProject: Boolean(input.activeProject),
    hasActiveQuestion: Boolean(input.activeProject?.active_question),
    workingMemoryStatus: input.activeProjectMemoryStatus ?? null,
    projectMemoryStatus: input.activeProjectMemoryStatus ?? null,
    projectMapStatus: input.activeProjectMapStatus ?? null,
    knowledgeWeavingAvailable: Boolean(input.obsidianEnabled),
    obsidianVaultStatus: input.obsidianVaultStatus ?? (input.obsidianEnabled ? "connected" : "disconnected"),
    lastProjectToolResultSummary: null,
    ttsState: playbackLabel(input.playback),
    playbackActive: Boolean(
      input.playback.isPlaying ||
        input.playback.isPaused ||
        input.playback.isGeneratingAudio ||
        input.playback.activeSegmentId,
    ),
    obsidianEnabled: input.obsidianEnabled ?? null,
    assistantProviderStatus: assistantProviderLabel(input.assistantStatus),
    openTaskCount: input.taskContext?.openTaskCount ?? null,
    dueTodayTaskCount: input.taskContext?.dueTodayTaskCount ?? null,
    overdueTaskCount: input.taskContext?.overdueTaskCount ?? null,
    nextTaskTitle: input.taskContext?.nextTaskTitle ?? null,
    timestamp: new Date().toISOString(),
    conversationMemory: input.conversationMemory ?? null,
    lastReadPassage: input.conversationMemory?.lastReadPassage ?? null,
  };
}
