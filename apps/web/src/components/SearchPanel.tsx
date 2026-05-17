// Study mode — full-text search across the document. A hit jumps the reader
// to that segment. Rendered inside the Workspace panel.

import { useState } from "react";
import type { FormEvent } from "react";
import type { SearchSegmentResult } from "../types";
import { searchDocumentSegments } from "../api/client";
import { messageOf } from "../format";

interface SearchPanelProps {
  documentId: string | null;
  onSelectResult: (segmentId: string) => void;
}

export function SearchPanel({ documentId, onSelectResult }: SearchPanelProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchSegmentResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    if (!documentId || !query.trim()) return;

    setIsSearching(true);
    setError(null);
    setHasSearched(true);
    try {
      const res = await searchDocumentSegments(documentId, query);
      setResults(res.results);
    } catch (err) {
      setError(messageOf(err));
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  }

  return (
    <section className="ws-card">
      <div className="ws-card-head">
        <span className="ws-card-title">Search</span>
      </div>
      <div className="ws-card-body">
        <form onSubmit={handleSearch} className="search-form">
          <input
            type="text"
            className="field"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search this document…"
            disabled={isSearching}
          />
          <button
            type="submit"
            className="btn btn-accent"
            disabled={isSearching || !query.trim()}
          >
            {isSearching ? "…" : "Search"}
          </button>
        </form>

        {error && <div className="inline-error">{error}</div>}

        {hasSearched && !isSearching && results.length === 0 && !error && (
          <p className="list-empty">No results found.</p>
        )}

        {results.length > 0 && (
          <div className="result-list">
            {results.map((r, i) => (
              <button
                key={i}
                type="button"
                className="result-row"
                onClick={() => onSelectResult(r.segment_id)}
              >
                <div className="result-meta">
                  <span>Page {r.page_number}</span>
                  <span className="result-score">
                    {Math.round(r.score * 100) / 100}
                  </span>
                </div>
                <div className="result-text">
                  {r.text.length > 120
                    ? r.text.slice(0, 120) + "…"
                    : r.text}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
