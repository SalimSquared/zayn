# Zayn Miss Lists

Miss Lists are document-scoped learning traces. They help Zayn remember what
is still shaky so study can target the exact weak points instead of repeating
what the user already understands.

## What Gets Stored

Local storage lives under:

```text
~/Library/Application Support/com.zayn/data/learning_traces/{document_id}.json
```

Each file stores:

- weak points: concepts, distinctions, terms, or arguments the user missed or
  needs to repair
- drill items: small active-recall questions generated from those weak points
- source links back to conversation/message/segment IDs when available
- mastery/status fields such as `new`, `weak`, `improving`, and `solid`

This is intentionally not a full spaced-repetition system yet.

## Weak Points

A weak point is a specific misunderstanding or fragile link, for example:

- mechanism vs regulation
- claim vs evidence
- why a document's argument matters
- a key term the user keeps forgetting
- a contrast pair that needs drilling

Weak points can be created manually from the Miss List tool or saved from a
Zayn assistant message.

## Drill Queue

The drill queue contains active-recall prompts tied to weak points when
possible. The first version supports:

- reveal expected answer
- mark Got it
- mark Missed
- delete

Future work can turn this into scheduled review, but the current goal is a
simple repair queue inside each document workspace.

## Obsidian Mirroring

If direct Obsidian writing is enabled, Zayn writes:

```text
{Obsidian Vault}/Documents/{Document}/Miss List.md
```

The file includes open weak points and queued/missed drills. It does not include
private learning-profile Markdown or full conversation transcripts.

## How This Differs From Generic Flashcards

Miss Lists are not a pile of generic cards. They are tied to the user's actual
conversation with a document:

- what confused the user
- what was missed
- what needs repair
- what Zayn should drill first

## Future Work

- automatic weak point suggestions from repeated confusion
- full conversational drill sessions
- spaced repetition and due dates
- cross-document weak point tracking
- exam mode
- export to flashcard systems
