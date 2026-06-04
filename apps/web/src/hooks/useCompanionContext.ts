import { useMemo } from "react";
import { prettyTitle } from "../format";
import type {
  AssistantStatusResponse,
  DocumentSummary,
  ReaderSelection,
  Segment,
  ZaynProject,
} from "../types";
import type { PlaybackController } from "../usePlayback";

export type CompanionChipTone = "ready" | "muted" | "active" | "future";

export interface CompanionContextChip {
  id: string;
  label: string;
  value: string;
  tone: CompanionChipTone;
}

export interface CompanionContextSnapshot {
  documentTitle: string | null;
  projectTitle: string | null;
  activeSourceTitle: string | null;
  selectionLabel: string | null;
  playbackLabel: string;
  assistantLabel: string;
  chips: CompanionContextChip[];
}

interface UseCompanionContextArgs {
  document: DocumentSummary | null;
  selectedContext: ReaderSelection | null;
  activeProject: ZaynProject | null;
  activeSegmentId: string | null;
  segments: Segment[];
  playback: PlaybackController;
  assistantStatus: AssistantStatusResponse | null;
}

function truncate(value: string, max = 34): string {
  const clean = value.trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trim()}...`;
}

function selectionLabel(selection: ReaderSelection | null): string | null {
  if (!selection) return null;
  const page =
    selection.page_start && selection.page_end
      ? selection.page_start === selection.page_end
        ? `p. ${selection.page_start}`
        : `pp. ${selection.page_start}-${selection.page_end}`
      : null;
  const words = selection.text.trim().split(/\s+/).filter(Boolean).length;
  return [page, `${words} words`].filter(Boolean).join(" · ");
}

function playbackLabel(playback: PlaybackController): string {
  if (playback.totalSegments === 0) return "No read-aloud queue";
  if (playback.isGeneratingAudio) return "Preparing audio";
  if (playback.isPlaying) return `Reading ${playback.activeIndex + 1}/${playback.totalSegments}`;
  if (playback.isPaused) return "Read-aloud paused";
  if (playback.hasFinished) return "Read-aloud finished";
  return "Read-aloud ready";
}

function activeSourceTitle(project: ZaynProject | null, document: DocumentSummary | null): string | null {
  if (!project || !document) return null;
  const source = project.source_summaries.find(
    (item) => item.document_id === document.document_id,
  );
  return source?.title ?? null;
}

export function useCompanionContext({
  document,
  selectedContext,
  activeProject,
  activeSegmentId,
  segments,
  playback,
  assistantStatus,
}: UseCompanionContextArgs): CompanionContextSnapshot {
  return useMemo(() => {
    const documentTitle = document ? prettyTitle(document.original_filename) : null;
    const projectTitle = activeProject?.title ?? null;
    const sourceTitle = activeSourceTitle(activeProject, document);
    const selectedLabel = selectionLabel(selectedContext);
    const activeSegmentIndex = activeSegmentId
      ? segments.findIndex((segment) => segment.id === activeSegmentId)
      : -1;
    const assistantLabel = assistantStatus?.configured
      ? `${assistantStatus.provider || "Assistant"} ready`
      : "Assistant not configured";
    const readLabel = playbackLabel(playback);

    const chips: CompanionContextChip[] = [
      {
        id: "document",
        label: "Document",
        value: documentTitle ? truncate(documentTitle) : "No document open",
        tone: documentTitle ? "ready" : "muted",
      },
      {
        id: "project",
        label: "Project",
        value: projectTitle ? truncate(projectTitle) : "No active project",
        tone: projectTitle ? "ready" : "muted",
      },
      {
        id: "selection",
        label: "Passage",
        value: selectedLabel ?? "No passage selected",
        tone: selectedLabel ? "active" : "muted",
      },
      {
        id: "source",
        label: "Source",
        value: sourceTitle ? truncate(sourceTitle) : "No active source",
        tone: sourceTitle ? "ready" : "muted",
      },
      {
        id: "segment",
        label: "Segment",
        value: activeSegmentIndex >= 0 ? `${activeSegmentIndex + 1}/${segments.length}` : "None selected",
        tone: activeSegmentIndex >= 0 ? "ready" : "muted",
      },
      {
        id: "tts",
        label: "TTS",
        value: readLabel,
        tone: playback.isPlaying ? "active" : playback.totalSegments ? "ready" : "muted",
      },
      {
        id: "assistant",
        label: "Assistant",
        value: assistantLabel,
        tone: assistantStatus?.configured ? "ready" : "future",
      },
    ];

    return {
      documentTitle,
      projectTitle,
      activeSourceTitle: sourceTitle,
      selectionLabel: selectedLabel,
      playbackLabel: readLabel,
      assistantLabel,
      chips,
    };
  }, [
    activeProject,
    activeSegmentId,
    assistantStatus,
    document,
    playback,
    segments,
    selectedContext,
  ]);
}
