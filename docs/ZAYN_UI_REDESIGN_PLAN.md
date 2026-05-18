# Zayn UI Redesign Plan

Zayn is moving from a feature-dashboard layout to a document-centered study
workspace. The implemented direction is **Medium Reader + Zayn Drawer**:

- reading is primary
- Zayn is powerful but collapsible
- document tools are grouped into a Notebook
- playback is always available but visually quiet

## Current Critique

The previous UI had the right product pieces, but the hierarchy was too loud:

- the reader shared equal weight with a permanent right panel
- Reading Setup, Search, Notes, Artifacts, and Miss List were exposed as blunt
  title-level buttons
- the UI used too many bright parchment/card surfaces
- the Zayn panel exposed controls like a form rather than a companion
- the playback bar felt like a full app frame instead of a native mini-player
- document tools reused generic cards, making them feel like separate panels

## Design Principles

1. Reading dominates the workspace.
2. Zayn is one action away, not permanently crowding the document.
3. Tools are contextual and grouped.
4. Dark mode is the default visual language.
5. Controls appear where they help, then get out of the way.
6. Existing document, TTS, conversation, artifact, memory, and miss-list flows
   must remain intact.

## Layout Concepts

### Medium Reader + Zayn Drawer

```text
[quiet library] [wide reader canvas] [Zayn handle]
                         -> Zayn slides open as needed
```

Best for deep reading and the current product direction.

### Reader Canvas + Command Dock

```text
[thin library] [full reader canvas]
          floating command/chat dock
```

Best long-term, but higher interaction risk.

### Study Workspace Split

```text
[library] [reader 70%] [Zayn 30%]
```

Easiest migration, but still risks feeling like a side-panel dashboard.

## Recommended Direction

Use **Medium Reader + Zayn Drawer**.

- Dark shell and quiet left library rail.
- Reader content centered with a larger article-like width.
- Zayn opens from a slim handle or reader toolbar action.
- Search, Notes, Artifacts, and Miss List live in a Notebook drawer.
- Reading Setup remains a focused modal/drawer.
- Playback becomes a floating mini-player.

## Feature Relocation

| Feature | Proposed Location |
|---|---|
| Library | Quiet left rail |
| Import PDF | Left rail |
| Parser selector | Import flow and Reading Setup |
| Reader | Main canvas |
| Reading Setup | Reader toolbar action |
| Search | Notebook tab |
| Notes | Notebook tab |
| Artifacts | Notebook tab |
| Miss List / Drill Queue | Notebook tab |
| Zayn chat | Collapsible drawer |
| Conversation selector | Zayn drawer |
| Learning lens | Zayn drawer chip/dropdown |
| Memory | Zayn drawer chip |
| Playback | Floating mini-player |
| Settings | App-level modal |

## Visual System

- Outer shell: deep green-black
- Reader backdrop: dark green-charcoal
- Reader text: warm ivory
- Cards/drawers: raised charcoal-green
- Accent: restrained gold
- Success: muted olive
- Danger: soft terracotta
- Reader font: `Iowan Old Style`, Georgia, Charter, serif
- UI font: Apple system stack

## Component Notes

### Sidebar

The rail should feel like a library spine, not an operations panel. Import and
settings remain available, but document reading takes visual priority.

### Reader

The reader should feel closer to a long-form article or book. Page markers,
segment highlighting, and metadata should be subtle.

### Zayn Drawer

The drawer is the conversation space. It keeps existing document-scoped
conversations, learning lens, memory, artifact actions, weak-point actions, and
Wispr-friendly input, but no longer permanently consumes reading space.

### Notebook

The Notebook groups Search, Notes, Artifacts, and Miss List. These are document
outputs and study traces, not primary app modes.

### Playback

Playback should feel like a native mini-player. It remains visible without
turning the whole bottom edge into a heavy toolbar.

## Implementation Phases

1. Dark shell and reader-first layout.
2. Collapsible Zayn drawer.
3. Notebook drawer for document tools.
4. Reading Setup polish.
5. Floating playback mini-player.
6. Responsive and contrast polish.

## Acceptance Checklist

- Reader visibly dominates the app.
- Zayn opens and closes without losing chat state.
- Notebook exposes Search, Notes, Artifacts, and Miss List.
- Reading Setup still applies filters and parser choices.
- Azure Ollie playback still works.
- Conversation messages are not duplicated.
- Artifact, weak point, and drill actions still work.
- All drawers and modals scroll without clipped controls.
