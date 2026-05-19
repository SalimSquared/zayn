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

## Zayn Drawer

The Zayn drawer should feel like a companion, not a settings form.

The drawer hierarchy is:

- compact Zayn header with a small close control
- subtle context chips for document context, learning lens, and memory
- compact conversation switcher with new chat as a small action
- rename/delete hidden behind a small menu
- message timeline as the main visual area
- bottom-anchored composer for typed or Wispr Flow dictated input

Empty chats show a calm centered state with a few natural starter prompts. Assistant message actions remain available, but they live behind a compact message menu so saved notes, artifacts, weak points, and drills do not visually crowd the conversation.

The composer is intentionally sticky at the bottom of the drawer. It supports Enter to send and Shift+Enter for new lines, with only a small Wispr Flow hint below the input.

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
