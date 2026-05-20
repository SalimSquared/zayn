import { useEffect, useState } from "react";
import type { MorningBriefingResponse } from "../types";
import {
  getTodayBriefing,
  runTtsBenchmark,
  saveTodayBriefing,
} from "../api/client";
import { messageOf } from "../format";

interface BriefingModalProps {
  onClose: () => void;
}

export function BriefingModal({ onClose }: BriefingModalProps) {
  const [briefing, setBriefing] = useState<MorningBriefingResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    getTodayBriefing()
      .then(setBriefing)
      .catch((err) => setError(messageOf(err)))
      .finally(() => setIsLoading(false));
  }, []);

  async function copyMarkdown() {
    if (!briefing) return;
    await navigator.clipboard.writeText(briefing.markdown);
    setOk("Briefing copied.");
  }

  async function saveToObsidian() {
    setError(null);
    setOk(null);
    try {
      const result = await saveTodayBriefing();
      setOk(`Saved to Obsidian: ${result.obsidian_path}`);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function speakBriefing() {
    if (!briefing) return;
    setIsSpeaking(true);
    setError(null);
    try {
      const result = await runTtsBenchmark({
        text: briefing.spoken_text,
        provider: "azure_speech",
        language: "en",
      });
      const audio = new Audio(result.audio_url);
      await audio.play();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsSpeaking(false);
    }
  }

  return (
    <div className="modal-scrim" role="presentation">
      <section className="modal assistant-modal" role="dialog" aria-modal="true" aria-label="Morning Briefing">
        <header className="modal-head">
          <div>
            <div className="modal-title">Morning Briefing</div>
            <div className="document-tool-subtitle">
              Local tasks, recent work, weak points, and open loops
            </div>
          </div>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="modal-body assistant-modal-body">
          {isLoading && <p className="list-empty">Gathering local context...</p>}
          {error && <div className="inline-error">{error}</div>}
          {ok && <div className="inline-ok">{ok}</div>}
          {briefing && (
            <>
              <div className="briefing-hero">
                <div className="briefing-date">{briefing.date}</div>
                <p>{briefing.spoken_text}</p>
              </div>
              <div className="briefing-actions">
                <button type="button" className="btn btn-accent btn-sm" onClick={speakBriefing} disabled={isSpeaking}>
                  {isSpeaking ? "Preparing..." : "Listen"}
                </button>
                <button type="button" className="btn btn-sm" onClick={copyMarkdown}>
                  Copy Markdown
                </button>
                <button type="button" className="btn btn-sm" onClick={saveToObsidian}>
                  Save to Obsidian
                </button>
              </div>
              <div className="briefing-sections">
                {briefing.sections.map((section) => (
                  <article key={section.title} className="briefing-section">
                    <h3>{section.title}</h3>
                    <ul>
                      {section.items.map((item, index) => (
                        <li key={`${section.title}-${index}`}>{item.text}</li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
