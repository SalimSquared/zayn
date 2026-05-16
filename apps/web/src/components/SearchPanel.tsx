import { useState, useRef } from "react";
import type { SearchSegmentResult } from "../types";
import { searchDocumentSegments } from "../api/client";
import { messageOf } from "../format";

interface SearchPanelProps {
  documentSelected: boolean;
  documentId: string | null;
  onSelectResult: (segmentId: string) => void;
}

export function SearchPanel({ documentSelected, documentId, onSelectResult }: SearchPanelProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchSegmentResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  async function handleSearch(e: React.FormEvent) {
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

  // Clear when document changes
  if (!documentSelected) return null;

  return (
    <section className="panel-card search-panel">
      <div className="card-head">
        <h3 className="card-title">Search Document</h3>
      </div>
      <div className="card-body">
        <form onSubmit={handleSearch} style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
          <input
            type="text"
            className="parser-select"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search this document..."
            style={{ flex: 1, padding: "6px" }}
            disabled={isSearching}
          />
          <button type="submit" className="upload-btn" disabled={isSearching || !query.trim()}>
            {isSearching ? "Searching..." : "Search"}
          </button>
        </form>

        {error && (
          <div style={{ color: "#d9534f", fontSize: "0.85rem", padding: "8px", backgroundColor: "#fdf0ef", borderRadius: "4px" }}>
            {error}
          </div>
        )}

        {hasSearched && !isSearching && results.length === 0 && !error && (
          <div style={{ color: "#999", fontSize: "0.85rem", fontStyle: "italic", textAlign: "center" }}>
            No results found.
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "300px", overflowY: "auto" }}>
          {results.map((r, i) => (
            <div 
              key={i} 
              style={{ padding: "8px", backgroundColor: "#f9f9f9", borderRadius: "4px", cursor: "pointer" }}
              onClick={() => onSelectResult(r.segment_id)}
            >
              <div style={{ fontSize: "0.75rem", color: "#888", marginBottom: "4px", display: "flex", justifyContent: "space-between" }}>
                <span>Page {r.page_number}</span>
                <span style={{opacity: 0.5}}>Score: {Math.round(r.score * 100) / 100}</span>
              </div>
              <div style={{ fontSize: "0.85rem" }}>
                {r.text.length > 100 ? r.text.substring(0, 100) + "..." : r.text}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}