import type { VoiceActionEvent } from "../voice/voicePresenceTypes";

interface VoiceActionEventStreamProps {
  events: VoiceActionEvent[];
}

export function VoiceActionEventStream({ events }: VoiceActionEventStreamProps) {
  if (events.length === 0) return null;

  // Show only latest 3-5 events
  const displayEvents = events.slice(0, 5);

  return (
    <div className="voice-event-stream">
      {displayEvents.map((ev, index) => (
        <div 
          key={ev.id} 
          className={`voice-event-chip level-${ev.level || "info"} ${index === 0 ? "latest" : "older"}`}
          title={ev.detail}
        >
          <span className="voice-event-indicator" />
          <span className="voice-event-label">{ev.label}</span>
          {ev.detail && index === 0 && (
            <span className="voice-event-detail">{ev.detail}</span>
          )}
        </div>
      ))}
    </div>
  );
}
