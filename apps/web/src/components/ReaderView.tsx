// The Reader — the heart of Zayn. A focused parchment reading surface that
// renders the document as pages -> blocks -> sentences.

import { useEffect, useRef } from "react";
import type { KeyboardEvent } from "react";
import type {
  BackendStatus,
  DocumentSummary,
  Highlight,
  Segment,
} from "../types";
import { formatDate, prettyTitle } from "../format";
import zaynLogo from "../assets/zayn-logo.png";

interface ReaderViewProps {
  document: DocumentSummary | null;
  segments: Segment[];
  activeSegmentId: string | null;
  isPlaying: boolean;
  isLoadingSegments: boolean;
  backendStatus: BackendStatus;
  onSelectSegment: (segmentId: string) => void;
  highlights?: Highlight[];
  onOpenReadingSetup?: () => void;
  onOpenSearch?: () => void;
  onOpenNotes?: () => void;
  onOpenArtifacts?: () => void;
  onOpenMissList?: () => void;
}

interface BlockGroup {
  blockId: string;
  segments: Segment[];
}

interface PageGroup {
  pageNumber: number;
  blocks: BlockGroup[];
}

/** Group an ordered segment list into pages, and pages into blocks. */
function groupByPageAndBlock(segments: Segment[]): PageGroup[] {
  const pages: PageGroup[] = [];
  for (const segment of segments) {
    let page = pages[pages.length - 1];
    if (!page || page.pageNumber !== segment.page_number) {
      page = { pageNumber: segment.page_number, blocks: [] };
      pages.push(page);
    }
    let block = page.blocks[page.blocks.length - 1];
    if (!block || block.blockId !== segment.block_id) {
      block = { blockId: segment.block_id, segments: [] };
      page.blocks.push(block);
    }
    block.segments.push(segment);
  }
  return pages;
}

const ARABIC_REGEX =
  /([؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]+(?:\s+[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]+)*)/g;

/** Render text so Arabic runs are tagged RTL while Latin stays LTR. */
function renderMixedScript(text: string) {
  const parts = text.split(ARABIC_REGEX);
  return parts.map((part, index) => {
    if (!part) return null;
    if (index % 2 === 1) {
      return (
        <span key={index} lang="ar" dir="rtl" className="arabic-span">
          {part}
        </span>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

export function ReaderView({
  document,
  segments,
  activeSegmentId,
  isPlaying,
  isLoadingSegments,
  backendStatus,
  onSelectSegment,
  highlights = [],
  onOpenReadingSetup,
  onOpenSearch,
  onOpenNotes,
  onOpenArtifacts,
  onOpenMissList,
}: ReaderViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Keep the active segment in view as playback advances — but only scroll
  // when it is actually off-screen, so clicking a visible segment is calm.
  useEffect(() => {
    if (!activeSegmentId) return;
    const container = scrollRef.current;
    if (!container) return;
    const element = container.querySelector(
      `[data-segment-id="${CSS.escape(activeSegmentId)}"]`,
    );
    if (!(element instanceof HTMLElement)) return;
    const containerRect = container.getBoundingClientRect();
    const elementRect = element.getBoundingClientRect();
    const fullyVisible =
      elementRect.top >= containerRect.top &&
      elementRect.bottom <= containerRect.bottom;
    if (!fullyVisible) {
      element.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [activeSegmentId]);

  if (!document) {
    const offline = backendStatus === "offline" || backendStatus === "error";
    return (
      <main className="reader">
        <div className="reader-empty">
          <img
            className="reader-empty-logo"
            src={zaynLogo}
            alt=""
            aria-hidden="true"
          />
          <h2 className="reader-empty-title">
            {offline ? "The reading engine is offline" : "Welcome to Zayn"}
          </h2>
          <p className="reader-empty-text">
            {offline
              ? "Start the local backend, then reload to import and read documents."
              : "Choose a document from your library, or import a PDF to begin a calm, structured reading session."}
          </p>
        </div>
      </main>
    );
  }

  function handleSegmentKeyDown(
    event: KeyboardEvent<HTMLSpanElement>,
    segmentId: string,
  ) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelectSegment(segmentId);
    }
  }

  const highlightedIds = new Set(highlights.map((h) => h.segment_id));
  const pages = groupByPageAndBlock(segments);

  return (
    <main className="reader">
      <header className="reader-header">
        <div className="reader-header-inner">
          <div className="reader-title-row">
            <h2 className="reader-title">
              {prettyTitle(document.original_filename)}
            </h2>
            <div className="reader-tools" aria-label="Document tools">
              <button
                type="button"
                className="reader-tool-btn primary"
                onClick={onOpenReadingSetup}
              >
                Reading Setup
              </button>
              <button
                type="button"
                className="reader-tool-btn"
                onClick={onOpenSearch}
              >
                Search
              </button>
              <button
                type="button"
                className="reader-tool-btn"
                onClick={onOpenNotes}
              >
                Notes
              </button>
              <button
                type="button"
                className="reader-tool-btn"
                onClick={onOpenArtifacts}
              >
                Artifacts
              </button>
              <button
                type="button"
                className="reader-tool-btn"
                onClick={onOpenMissList}
              >
                Miss List
              </button>
            </div>
          </div>
          <div className="reader-byline">
            <div className="meta-chips">
              <span className="chip">{document.page_count} pages</span>
              <span className="chip">{document.block_count} blocks</span>
              <span className="chip">{document.segment_count} segments</span>
              <span className="chip chip-soft">{document.parser}</span>
            </div>
            {formatDate(document.created_at) && (
              <span className="reader-date">
                Imported {formatDate(document.created_at)}
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="reader-scroll" ref={scrollRef}>
        <div className="reader-inner">
          {isLoadingSegments ? (
            <p className="reader-loading">Loading the reading stream…</p>
          ) : segments.length === 0 ? (
            <div className="reader-empty inline">
              <h2 className="reader-empty-title">No readable text</h2>
              <p className="reader-empty-text">
                Zayn could not extract readable text from this PDF. It may be
                a scanned document — try the Docling parser, or OCR support is
                coming in a later phase.
              </p>
            </div>
          ) : (
            pages.map((page) => (
              <section key={page.pageNumber} className="page-group">
                <div className="page-marker">
                  <span>Page {page.pageNumber}</span>
                </div>
                {page.blocks.map((block) => (
                  <p key={block.blockId} className="paragraph">
                    {block.segments.map((segment) => {
                      const isActive = segment.id === activeSegmentId;
                      const className =
                        "sentence" +
                        (isActive ? " active" : "") +
                        (isActive && isPlaying ? " playing" : "") +
                        (highlightedIds.has(segment.id) ? " highlighted" : "");
                      return (
                        <span
                          key={segment.id}
                          data-segment-id={segment.id}
                          dir="auto"
                          role="button"
                          tabIndex={0}
                          className={className}
                          onClick={() => onSelectSegment(segment.id)}
                          onKeyDown={(event) =>
                            handleSegmentKeyDown(event, segment.id)
                          }
                        >
                          {renderMixedScript(segment.display_text)}
                        </span>
                      );
                    })}
                  </p>
                ))}
              </section>
            ))
          )}
        </div>
      </div>
    </main>
  );
}
