# Zayn Workspace UI

Zayn is now framed around a document workspace instead of a set of competing tools.

The primary screen model is:

- Library on the left
- Document reader in the center
- Zayn conversation panel on the right
- Playback controls at the bottom

## Document + Zayn

When a document is open, the right panel is dedicated to Zayn conversations. It keeps the document-scoped chat selector, new chat controls, current context, and learning lens in one place.

Visible learning or study modes are intentionally de-emphasized. Zayn should infer whether the user wants explanation, drilling, notes, source-checking, or a listenable lecture from the natural question and the selected learning profile.

## Reading Setup

The old Clean workspace is now a reader toolbar action named **Reading Setup**.

Reading Setup contains:

- Reading Area margins
- Cleanup filters
- Parser choice and Docling setup
- Compact Document Intelligence

Manual control is primary. Document Intelligence remains a quiet helper and should not dominate the panel.

## Search, Notes, and Artifacts

Search, Notes, Highlights, and Artifacts are document tools available from the reader header. They are still part of the workspace, but they no longer compete with Zayn as a primary mode.

Notes are now saved as artifact type `note`, and assistant responses can be saved directly from the conversation as notes or artifacts. This keeps study outputs close to the document and conversation flow, while preserving search and highlight behavior.

## Future Missions

- Richer artifact cards and inline artifact editing
- Better Obsidian backlinks and note linking
- Persistent highlights and source-backed claims
- Conversation summaries and memory
- Push-to-talk later, after the document workspace feels natural
