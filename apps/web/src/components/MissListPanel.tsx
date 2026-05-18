// Document learning traces: weak points and a small active-recall queue.

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { DrillItem, LearningTrace, MasteryLevel, WeakPoint } from "../types";
import {
  createDrillItem,
  createWeakPoint,
  deleteDrillItem,
  deleteWeakPoint,
  generateDrillFromWeakPoint,
  getLearningTrace,
  updateDrillItem,
  updateWeakPoint,
} from "../api/client";
import { messageOf } from "../format";

interface MissListPanelProps {
  documentId: string | null;
}

const MASTERY_LABELS: Record<MasteryLevel, string> = {
  new: "New",
  weak: "Weak",
  improving: "Improving",
  solid: "Solid",
};

function emptyTrace(documentId: string): LearningTrace {
  return {
    document_id: documentId,
    weak_points: [],
    drill_items: [],
    updated_at: null,
  };
}

function titleFromWeakPoint(weakPoint: WeakPoint): string {
  return weakPoint.title || "Untitled weak point";
}

export function MissListPanel({ documentId }: MissListPanelProps) {
  const [trace, setTrace] = useState<LearningTrace | null>(null);
  const [activeTab, setActiveTab] = useState<"weak_points" | "drills">(
    "weak_points",
  );
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [expandedDrillId, setExpandedDrillId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMessage, setOkMessage] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setOkMessage(null);
    setNewTitle("");
    setNewDescription("");
    setExpandedDrillId(null);
    if (!documentId) {
      setTrace(null);
      return;
    }
    getLearningTrace(documentId)
      .then(setTrace)
      .catch((err) => setError(messageOf(err)));
  }, [documentId]);

  const weakPoints = trace?.weak_points ?? [];
  const drillItems = trace?.drill_items ?? [];
  const queuedDrills = useMemo(
    () =>
      drillItems.filter((item) =>
        ["queued", "missed"].includes(item.status),
      ),
    [drillItems],
  );

  function flash(message: string) {
    setOkMessage(message);
    window.setTimeout(() => setOkMessage(null), 3200);
  }

  async function handleCreateWeakPoint(event: FormEvent) {
    event.preventDefault();
    if (!documentId || !newTitle.trim()) return;
    setIsSaving(true);
    setError(null);
    try {
      const result = await createWeakPoint(documentId, {
        title: newTitle,
        description: newDescription,
        mastery: "new",
        tags: ["manual"],
      });
      setTrace(result.trace);
      setNewTitle("");
      setNewDescription("");
      flash("Weak point added.");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsSaving(false);
    }
  }

  async function patchWeakPoint(
    weakPoint: WeakPoint,
    patch: Partial<Pick<WeakPoint, "title" | "description" | "status" | "mastery" | "tags">>,
  ) {
    if (!documentId) return;
    setError(null);
    try {
      const result = await updateWeakPoint(documentId, weakPoint.id, patch);
      setTrace(result.trace);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleEditWeakPoint(weakPoint: WeakPoint) {
    const nextTitle = window.prompt("Weak point title", weakPoint.title);
    if (nextTitle === null) return;
    const nextDescription = window.prompt(
      "What should Zayn remember here?",
      weakPoint.description,
    );
    if (nextDescription === null) return;
    await patchWeakPoint(weakPoint, {
      title: nextTitle,
      description: nextDescription,
    });
  }

  async function handleDeleteWeakPoint(weakPoint: WeakPoint) {
    if (!documentId) return;
    if (!window.confirm(`Delete "${titleFromWeakPoint(weakPoint)}"?`)) return;
    setError(null);
    try {
      const result = await deleteWeakPoint(documentId, weakPoint.id);
      setTrace(result.trace);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleGenerateDrill(weakPoint: WeakPoint) {
    if (!documentId) return;
    setError(null);
    try {
      const result = await generateDrillFromWeakPoint(documentId, weakPoint.id);
      setTrace(result.trace);
      setActiveTab("drills");
      setExpandedDrillId(result.drill_item.id);
      flash("Drill added to the queue.");
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleCreateManualDrill() {
    if (!documentId) return;
    const question = window.prompt("Drill question");
    if (!question?.trim()) return;
    const expected = window.prompt("Expected answer", "") ?? "";
    setError(null);
    try {
      const result = await createDrillItem(documentId, {
        question,
        expected_answer: expected,
      });
      setTrace(result.trace);
      setExpandedDrillId(result.drill_item.id);
      setActiveTab("drills");
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function patchDrillItem(drill: DrillItem, status: DrillItem["status"]) {
    if (!documentId) return;
    setError(null);
    try {
      const result = await updateDrillItem(documentId, drill.id, { status });
      setTrace(result.trace);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleDeleteDrill(drill: DrillItem) {
    if (!documentId) return;
    setError(null);
    try {
      const result = await deleteDrillItem(documentId, drill.id);
      setTrace(result.trace);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  if (!documentId) {
    return (
      <section className="ws-card">
        <div className="ws-card-body">
          <p className="list-empty">Select a document to open its miss list.</p>
        </div>
      </section>
    );
  }

  const currentTrace = trace ?? emptyTrace(documentId);

  return (
    <section className="ws-card miss-list-panel">
      <div className="ws-card-head">
        <span className="ws-card-title">Miss List</span>
        <span className="status-pill">
          {weakPoints.length} weak · {queuedDrills.length} queued
        </span>
      </div>
      <div className="ws-card-body">
        <p className="ws-note">
          Track what is still shaky, then drill only the parts that need repair.
        </p>

        <div className="chip-row">
          <button
            type="button"
            className={`btn btn-sm${activeTab === "weak_points" ? " btn-accent" : ""}`}
            onClick={() => setActiveTab("weak_points")}
          >
            Weak Points
          </button>
          <button
            type="button"
            className={`btn btn-sm${activeTab === "drills" ? " btn-accent" : ""}`}
            onClick={() => setActiveTab("drills")}
          >
            Drill Queue
          </button>
        </div>

        {error && <div className="inline-error">{error}</div>}
        {okMessage && <div className="inline-ok">{okMessage}</div>}

        {activeTab === "weak_points" && (
          <>
            <form onSubmit={handleCreateWeakPoint} className="note-form">
              <input
                className="field"
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="Weak point title, e.g. Mechanism vs regulation"
                disabled={isSaving}
              />
              <textarea
                className="field field-textarea"
                value={newDescription}
                onChange={(event) => setNewDescription(event.target.value)}
                placeholder="What should Zayn remember or repair?"
                disabled={isSaving}
                rows={3}
              />
              <button
                type="submit"
                className="btn btn-accent btn-block"
                disabled={isSaving || !newTitle.trim()}
              >
                {isSaving ? "Adding..." : "Add weak point"}
              </button>
            </form>

            <div className="learning-list">
              {currentTrace.weak_points.length === 0 ? (
                <p className="list-empty">No weak points saved yet.</p>
              ) : (
                currentTrace.weak_points.map((weakPoint) => (
                  <article key={weakPoint.id} className="learning-card">
                    <div className="learning-card-head">
                      <div>
                        <div className="learning-title">{weakPoint.title}</div>
                        <div className="learning-meta">
                          {weakPoint.status} · {MASTERY_LABELS[weakPoint.mastery]}
                        </div>
                      </div>
                      <select
                        className="field field-compact"
                        value={weakPoint.mastery}
                        onChange={(event) =>
                          patchWeakPoint(weakPoint, {
                            mastery: event.target.value as MasteryLevel,
                          })}
                      >
                        <option value="new">New</option>
                        <option value="weak">Weak</option>
                        <option value="improving">Improving</option>
                        <option value="solid">Solid</option>
                      </select>
                    </div>
                    {weakPoint.description && (
                      <div className="learning-description">
                        {weakPoint.description}
                      </div>
                    )}
                    {weakPoint.tags.length > 0 && (
                      <div className="chip-row chip-row-tight">
                        {weakPoint.tags.map((tag) => (
                          <span key={tag} className="status-pill">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="message-actions visible">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleEditWeakPoint(weakPoint)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleGenerateDrill(weakPoint)}
                      >
                        Make Drill
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          patchWeakPoint(weakPoint, {
                            mastery: "solid",
                            status: "closed",
                          })}
                      >
                        Mark Solid
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        onClick={() => handleDeleteWeakPoint(weakPoint)}
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </>
        )}

        {activeTab === "drills" && (
          <>
            <div className="chip-row">
              <button
                type="button"
                className="btn btn-accent btn-sm"
                onClick={handleCreateManualDrill}
              >
                Add drill
              </button>
            </div>
            <div className="learning-list">
              {currentTrace.drill_items.length === 0 ? (
                <p className="list-empty">No drill questions queued yet.</p>
              ) : (
                currentTrace.drill_items.map((drill) => (
                  <article key={drill.id} className="learning-card">
                    <div className="learning-card-head">
                      <div>
                        <div className="learning-title">{drill.question}</div>
                        <div className="learning-meta">{drill.status}</div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          setExpandedDrillId((current) =>
                            current === drill.id ? null : drill.id,
                          )}
                      >
                        {expandedDrillId === drill.id ? "Hide answer" : "Reveal answer"}
                      </button>
                    </div>
                    {expandedDrillId === drill.id && (
                      <div className="learning-answer">
                        {drill.expected_answer || "No expected answer yet."}
                      </div>
                    )}
                    <div className="message-actions visible">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => patchDrillItem(drill, "mastered")}
                      >
                        Got it
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => patchDrillItem(drill, "missed")}
                      >
                        Missed
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        onClick={() => handleDeleteDrill(drill)}
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
