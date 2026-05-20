import { useState } from "react";
import type { ObsidianSearchResult } from "../types";
import { searchObsidian } from "../api/client";
import { messageOf } from "../format";

interface CommandModalProps {
  onClose: () => void;
  onOpenBriefing: () => void;
  onOpenTasks: () => void;
  onOpenMissList: () => void;
  onOpenZayn: () => void;
  onContinueRecentDocument: () => void;
}

export function CommandModal({
  onClose,
  onOpenBriefing,
  onOpenTasks,
  onOpenMissList,
  onOpenZayn,
  onContinueRecentDocument,
}: CommandModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ObsidianSearchResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  async function runSearch() {
    if (!query.trim()) return;
    setIsSearching(true);
    setError(null);
    try {
      const res = await searchObsidian(query, 10);
      setResults(res.results);
    } catch (err) {
      setError(messageOf(err));
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  }

  return (
    <div className="modal-scrim" role="presentation">
      <section className="modal command-modal" role="dialog" aria-modal="true" aria-label="Zayn Command">
        <header className="modal-head">
          <div>
            <div className="modal-title">Zayn Command</div>
            <div className="document-tool-subtitle">Briefing, tasks, and local vault search</div>
          </div>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="modal-body command-body">
          <div className="command-grid">
            <button type="button" onClick={onOpenBriefing}>Morning Briefing</button>
            <button type="button" onClick={onOpenTasks}>Open Tasks</button>
            <button type="button" onClick={onOpenMissList}>Review Weak Points</button>
            <button type="button" onClick={onOpenZayn}>Ask Zayn</button>
            <button type="button" onClick={onContinueRecentDocument}>Continue Recent Document</button>
            <button type="button" onClick={onOpenTasks}>Create Task</button>
          </div>
          <div className="search-form command-search">
            <input
              className="field"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void runSearch();
              }}
              placeholder="Search Obsidian notes..."
            />
            <button type="button" className="btn btn-accent" onClick={runSearch} disabled={isSearching || !query.trim()}>
              {isSearching ? "Searching..." : "Search"}
            </button>
          </div>
          {error && <div className="inline-error">{error}</div>}
          <div className="vault-results">
            {results.length === 0 && !error ? (
              <p className="list-empty">Search your configured Obsidian vault by keyword.</p>
            ) : (
              results.map((result) => (
                <article key={result.path} className="vault-result">
                  <div className="vault-result-title">{result.title}</div>
                  <div className="vault-result-path">{result.relative_path ?? result.path}</div>
                  <p>{result.snippet}</p>
                </article>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
