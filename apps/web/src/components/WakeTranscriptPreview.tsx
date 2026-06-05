import { useState, useEffect } from "react";
import type { VoiceTranscript } from "../voice/voiceTypes";

interface WakeTranscriptPreviewProps {
  transcript: VoiceTranscript;
  onSend: (text: string) => void;
  onCancel: () => void;
}

export function WakeTranscriptPreview({
  transcript,
  onSend,
  onCancel,
}: WakeTranscriptPreviewProps) {
  const [editedText, setEditedText] = useState(transcript.text);

  useEffect(() => {
    setEditedText(transcript.text);
  }, [transcript]);

  return (
    <div className="voice-transcript-card wake-transcript-preview">
      <div className="voice-ptt-head">
        <div>
          <span className="voice-ptt-kicker">
            {transcript.source === "wake_followup" ? "Follow-up after Zayn" : "Heard after Hey Zayn"}
          </span>
          <strong>{transcript.provider}</strong>
        </div>
      </div>
      
      <label htmlFor="wake-transcript-edit">Verify command</label>
      <textarea
        id="wake-transcript-edit"
        value={editedText}
        onChange={(e) => setEditedText(e.target.value)}
        rows={3}
        autoFocus
      />
      <small>This will run as a normal Ask Zayn command.</small>
      
      <div className="voice-transcript-actions">
        <button 
          type="button" 
          className="btn-primary"
          onClick={() => onSend(editedText)} 
          disabled={!editedText.trim()}
        >
          Send to Zayn
        </button>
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
