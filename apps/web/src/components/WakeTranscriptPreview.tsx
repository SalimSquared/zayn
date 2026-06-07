import { useState, useEffect, useRef } from "react";
import type { VoiceTranscript } from "../voice/voiceTypes";

interface WakeTranscriptPreviewProps {
  transcript: VoiceTranscript;
  onSend: (text: string) => void;
  onCancel: () => void;
  handsFreeReview?: {
    enabled: boolean;
    countdownMs: number;
    reason: string;
  };
  onRequireReview?: () => void;
}

export function WakeTranscriptPreview({
  transcript,
  onSend,
  onCancel,
  handsFreeReview,
  onRequireReview,
}: WakeTranscriptPreviewProps) {
  const [editedText, setEditedText] = useState(transcript.text);
  const [countdownMs, setCountdownMs] = useState(handsFreeReview?.countdownMs ?? 0);
  const [autoReviewActive, setAutoReviewActive] = useState(Boolean(handsFreeReview?.enabled));
  const autoSentRef = useRef(false);

  useEffect(() => {
    setEditedText(transcript.text);
    setCountdownMs(handsFreeReview?.countdownMs ?? 0);
    setAutoReviewActive(Boolean(handsFreeReview?.enabled));
    autoSentRef.current = false;
  }, [transcript, handsFreeReview?.enabled, handsFreeReview?.countdownMs]);

  useEffect(() => {
    if (!handsFreeReview?.enabled || !autoReviewActive || !editedText.trim()) return;
    if (countdownMs <= 0 && !autoSentRef.current) {
      autoSentRef.current = true;
      onSend(editedText);
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdownMs((current) => Math.max(0, current - 250));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [autoReviewActive, countdownMs, editedText, handsFreeReview?.enabled, onSend]);

  const countdownSeconds = Math.ceil(countdownMs / 1000);

  return (
    <div className="voice-transcript-card wake-transcript-preview">
      <div className="voice-ptt-head">
        <div>
          <span className="voice-ptt-kicker">
            {transcript.source === "wake_followup" ? "Follow-up after Zayn" : "Heard after Hey Zayn"}
          </span>
          <strong>{transcript.provider === "cartesia" ? "Cartesia Ink" : transcript.provider === "openai" ? "OpenAI" : transcript.provider}</strong>
        </div>
      </div>
      
      <label htmlFor="wake-transcript-edit">Verify command</label>
      <textarea
        id="wake-transcript-edit"
        value={editedText}
        onChange={(e) => {
          setEditedText(e.target.value);
          setAutoReviewActive(false);
        }}
        rows={3}
        autoFocus
      />
      {handsFreeReview?.enabled && autoReviewActive ? (
        <small className="wake-countdown-note">
          Read-only reply in {countdownSeconds}... {handsFreeReview.reason}
        </small>
      ) : (
        <small>This will run as a normal Ask Zayn command.</small>
      )}
      
      <div className="voice-transcript-actions">
        <button 
          type="button" 
          className="btn-primary"
          onClick={() => onSend(editedText)} 
          disabled={!editedText.trim()}
        >
          {handsFreeReview?.enabled ? "Send now" : "Send to Zayn"}
        </button>
        {handsFreeReview?.enabled && autoReviewActive && (
          <button
            type="button"
            className="voice-ptt-secondary"
            onClick={() => setAutoReviewActive(false)}
          >
            Edit
          </button>
        )}
        {handsFreeReview?.enabled && onRequireReview && (
          <button
            type="button"
            className="voice-ptt-secondary"
            onClick={() => {
              setAutoReviewActive(false);
              onRequireReview();
            }}
          >
            Require review
          </button>
        )}
        <button 
          type="button" 
          className="voice-ptt-secondary" 
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
