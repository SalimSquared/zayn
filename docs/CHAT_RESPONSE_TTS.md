# Zayn Chat Response TTS

Zayn chat replies can be spoken with the same voice system used for document
reading. Azure Ollie remains the intended default voice.

## Endpoint

```http
POST /tts/messages/{document_id}/{conversation_id}/{message_id}
GET  /audio/messages/{audio_filename}
```

Only stored assistant messages can be synthesized. User messages are rejected.

## Cache

Assistant reply audio is cached locally under:

```text
~/Library/Application Support/com.zayn/data/audio_cache/messages/
```

The cache key includes:

- conversation id
- message id
- provider
- voice
- detected language
- text hash

Replaying the same response should reuse cached audio.

## UI Behavior

Assistant messages show a small inline Listen control. When the user starts
playing a Zayn reply, document reading playback is paused so the two audio
streams do not compete.

Long replies are limited in v1. If a response is too long to speak as one clip,
Zayn asks the user to request a shorter spoken recap.

