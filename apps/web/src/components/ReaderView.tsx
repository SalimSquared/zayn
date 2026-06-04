// The Reader — the heart of Zayn. A focused parchment reading surface that
// renders the document as pages -> blocks -> sentences.

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type {
  BackendStatus,
  DocumentSummary,
  DocumentSection,
  Highlight,
  ReaderSelection,
  Segment,
} from "../types";
import { formatDate, prettyTitle } from "../format";
import zaynLogo from "../assets/zayn-logo.png";

interface ReaderViewProps {
  document: DocumentSummary | null;
  segments: Segment[];
  sections?: DocumentSection[];
  activeSection?: DocumentSection | null;
  activeSegmentId: string | null;
  isPlaying: boolean;
  isLoadingSegments: boolean;
  backendStatus: BackendStatus;
  onSelectSegment: (segmentId: string) => void;
  highlights?: Highlight[];
  onOpenReadingSetup?: () => void;
  onOpenNotebook?: () => void;
  onEditTextDocument?: () => void;
  onLoadSection?: (section: DocumentSection) => void;
  onPrepareSection?: (section: DocumentSection) => void;
  onPrepareFull?: () => void;
  onSelectionChange?: (selection: ReaderSelection | null) => void;
  onBookmarkSegment?: (segment: Segment) => void;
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
  sections = [],
  activeSection = null,
  activeSegmentId,
  isPlaying,
  isLoadingSegments,
  backendStatus,
  onSelectSegment,
  highlights = [],
  onOpenReadingSetup,
  onOpenNotebook,
  onEditTextDocument,
  onLoadSection,
  onPrepareSection,
  onPrepareFull,
  onSelectionChange,
  onBookmarkSegment,
}: ReaderViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastScrollTopRef = useRef(0);
  const revealTimeoutRef = useRef<number | null>(null);
  const [isHeaderRevealed, setIsHeaderRevealed] = useState(true);
  const [isHeaderHovered, setIsHeaderHovered] = useState(false);

  useEffect(() => {
    lastScrollTopRef.current = 0;
    setIsHeaderRevealed(true);
    setIsHeaderHovered(false);
    if (revealTimeoutRef.current) {
      window.clearTimeout(revealTimeoutRef.current);
      revealTimeoutRef.current = null;
    }
  }, [document?.document_id]);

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

  useEffect(() => {
    return () => {
      if (revealTimeoutRef.current) {
        window.clearTimeout(revealTimeoutRef.current);
      }
    };
  }, []);

  // Capture text selections made inside the reader scroll area.
  useEffect(() => {
    if (!onSelectionChange) return;
    const notifySelection = onSelectionChange;

    function handleMouseUp() {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const text = sel.toString().trim();
      if (text.length < 4) return; // ignore accidental micro-selections

      const container = scrollRef.current;
      if (!container) return;

      const range = sel.getRangeAt(0);
      // Only capture if the selection is fully within the reader scroll area.
      if (!container.contains(range.commonAncestorContainer)) return;

      const segmentIds: string[] = [];
      const blockIds: string[] = [];
      const pageNumbers: number[] = [];

      const spans = container.querySelectorAll<HTMLElement>("[data-segment-id]");
      for (const span of spans) {
        if (sel.containsNode(span, true)) {
          const segId = span.dataset.segmentId;
          if (segId && !segmentIds.includes(segId)) segmentIds.push(segId);
          const blockId = span.dataset.blockId;
          if (blockId && !blockIds.includes(blockId)) blockIds.push(blockId);
          const pageNum = span.dataset.pageNumber;
          if (pageNum) pageNumbers.push(Number(pageNum));
        }
      }

      const pageStart = pageNumbers.length > 0 ? Math.min(...pageNumbers) : null;
      const pageEnd = pageNumbers.length > 0 ? Math.max(...pageNumbers) : null;

      notifySelection({
        type: "reader_selection",
        text,
        document_id: document?.document_id ?? "",
        segment_ids: segmentIds,
        page_start: pageStart,
        page_end: pageEnd,
        block_ids: blockIds,
        char_count: text.length,
        source_label: "Selected passage",
      });
    }

    window.addEventListener("mouseup", handleMouseUp);
    return () => window.removeEventListener("mouseup", handleMouseUp);
  }, [onSelectionChange, document?.document_id]);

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
  const isLargeDocument = document.import_mode === "large_document";
  const activeIndex = activeSection?.index ?? document.active_section_index ?? 0;
  const previousSection = sections.find((section) => section.index === activeIndex - 1);
  const nextSection = sections.find((section) => section.index === activeIndex + 1);

  function handleReaderScroll() {
    const container = scrollRef.current;
    if (!container) return;
    const nextTop = container.scrollTop;
    const previousTop = lastScrollTopRef.current;
    const delta = nextTop - previousTop;
    lastScrollTopRef.current = nextTop;

    if (revealTimeoutRef.current) {
      window.clearTimeout(revealTimeoutRef.current);
      revealTimeoutRef.current = null;
    }

    if (nextTop < 48) {
      setIsHeaderRevealed(true);
      return;
    }

    if (delta > 8) {
      setIsHeaderHovered(false);
      setIsHeaderRevealed(false);
    }
  }

  function revealHeaderFromTop() {
    if (revealTimeoutRef.current) {
      window.clearTimeout(revealTimeoutRef.current);
      revealTimeoutRef.current = null;
    }
    setIsHeaderHovered(true);
    setIsHeaderRevealed(true);
  }

  function maybeReleaseHeader() {
    setIsHeaderHovered(false);
    const container = scrollRef.current;
    if (!container || container.scrollTop < 48) return;
    revealTimeoutRef.current = window.setTimeout(() => {
      setIsHeaderRevealed(false);
    }, 650);
  }

  const headerVisible = isHeaderRevealed || isHeaderHovered;

  return (
    <main className={`reader${headerVisible ? " header-revealed" : " header-hidden"}`}>
      <div
        className="reader-top-reveal-zone"
        onMouseEnter={revealHeaderFromTop}
        onMouseMove={revealHeaderFromTop}
        aria-hidden="true"
      />
      <header
        className="reader-header"
        onMouseEnter={revealHeaderFromTop}
        onMouseMove={revealHeaderFromTop}
        onMouseLeave={maybeReleaseHeader}
        onFocus={revealHeaderFromTop}
        onBlur={maybeReleaseHeader}
      >
        <div className="reader-header-inner">
          <div className="reader-title-row">
            <h2 className="reader-title">
              {prettyTitle(document.original_filename)}
            </h2>
            <div className="reader-tools" aria-label="Document tools">
              {activeSegmentId && onBookmarkSegment && (
                <button
                  type="button"
                  className="reader-tool-btn bookmark-tool-btn"
                  title="Bookmark current segment"
                  onClick={() => {
                    const seg = segments.find((s) => s.id === activeSegmentId);
                    if (seg) onBookmarkSegment(seg);
                  }}
                >
                  Bookmark
                </button>
              )}
              <details className="reader-actions-menu">
                <summary className="reader-tool-btn primary">Document</summary>
                <div className="reader-actions-popover" role="menu" aria-label="Document actions">
                  <button type="button" role="menuitem" onClick={onOpenReadingSetup}>
                    Setup and parser
                  </button>
                  <button type="button" role="menuitem" onClick={onOpenNotebook}>
                    Notebook
                  </button>
                  {document.source_kind === "text" && onEditTextDocument && (
                    <button type="button" role="menuitem" onClick={onEditTextDocument}>
                      Edit text source
                    </button>
                  )}
                  {activeSegmentId && onBookmarkSegment && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const seg = segments.find((s) => s.id === activeSegmentId);
                        if (seg) onBookmarkSegment(seg);
                      }}
                    >
                      Bookmark current segment
                    </button>
                  )}
                </div>
              </details>
            </div>
          </div>
          {isLargeDocument && activeSection && (
            <div className="section-nav">
              <span className="section-nav-label">
                Pages {activeSection.page_start}-{activeSection.page_end} of {document.page_count}
              </span>
              <span className={`status-pill section-${activeSection.status}`}>
                {activeSection.status}
              </span>
              <button
                type="button"
                className="reader-tool-btn"
                disabled={!previousSection}
                onClick={() => previousSection && onLoadSection?.(previousSection)}
              >
                Previous
              </button>
              {nextSection && nextSection.status === "ready" ? (
                <button
                  type="button"
                  className="reader-tool-btn"
                  onClick={() => onLoadSection?.(nextSection)}
                >
                  Next
                </button>
              ) : nextSection ? (
                <button
                  type="button"
                  className="reader-tool-btn primary"
                  onClick={() => onPrepareSection?.(nextSection)}
                >
                  Prepare next
                </button>
              ) : (
                <span className="chip chip-soft">End of document</span>
              )}
              {document.page_count <= 100 &&
                (document.parsed_sections_count ?? 0) < (document.total_sections ?? sections.length) && (
                  <button
                    type="button"
                    className="reader-tool-btn"
                    onClick={onPrepareFull}
                  >
                    Prepare full
                  </button>
                )}
            </div>
          )}
          <div className="reader-byline">
            <div className="meta-chips">
              <span className="chip">
                {document.source_kind === "text"
                  ? `${document.page_count} text page${document.page_count === 1 ? "" : "s"}`
                  : `${document.page_count} pages`}
              </span>
              {isLargeDocument ? (
                <span className="chip">
                  {document.parsed_sections_count ?? 0}/{document.total_sections ?? sections.length} sections ready
                </span>
              ) : (
                <>
                  <span className="chip">{document.block_count} blocks</span>
                  <span className="chip">{document.segment_count} segments</span>
                </>
              )}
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

      <div className="reader-scroll" ref={scrollRef} onScroll={handleReaderScroll}>
        <div className="reader-header-spacer" aria-hidden="true" />
        <div className="reader-inner">
          {isLoadingSegments ? (
            <p className="reader-loading">Loading the reading stream…</p>
          ) : isLargeDocument && activeSection?.status === "failed" ? (
            <div className="reader-empty inline">
              <h2 className="reader-empty-title">Advanced parsing needs attention</h2>
              <p className="reader-empty-text">
                Section {activeSection.index + 1} failed for pages{" "}
                {activeSection.page_start}-{activeSection.page_end}.{" "}
                {activeSection.error_message ?? "Retry Advanced parsing for this section."}
              </p>
              <button
                type="button"
                className="reader-tool-btn primary"
                onClick={() => onPrepareSection?.(activeSection)}
              >
                Retry section
              </button>
            </div>
          ) : segments.length === 0 ? (
            <div className="reader-empty inline">
              <h2 className="reader-empty-title">No readable text</h2>
              <p className="reader-empty-text">
                Zayn could not extract readable text from this PDF. It may be
                a scanned document — open Reading Setup and try Cloud Advanced
                Mistral OCR for this section.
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
                          data-block-id={block.blockId}
                          data-page-number={String(page.pageNumber)}
                          dir="auto"
                          role="button"
                          tabIndex={0}
                          className={className}
                          onClick={() => onSelectSegment(segment.id)}
                          onKeyDown={(event) =>
                            handleSegmentKeyDown(event, segment.id)
                          }
                          onContextMenu={(event) => {
                            if (!onBookmarkSegment) return;
                            event.preventDefault();
                            onBookmarkSegment(segment);
                          }}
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
