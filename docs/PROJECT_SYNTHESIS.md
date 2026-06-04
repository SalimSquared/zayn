# Project Synthesis

Project synthesis creates a reviewed multi-source note under:

`03 Projects/{Project}/Syntheses/{Title}.md`

## Preview

The preview endpoint prepares:

- proposed title
- destination path
- source list
- markdown draft
- proposed `Project.md` update
- warnings and confidence

The v1 synthesis builder is deterministic and conservative. It separates source intake, accepted memory, retrieved knowledge, and open questions. It does not invent source evidence.

## Apply

Apply writes the synthesis note only after user confirmation.

Repeated apply calls for the same destination are idempotent: Zayn reports that the file already exists instead of creating duplicates.

After apply, Zayn updates:

- `Project.md` managed Syntheses section
- `Project Map.md` Syntheses section if the map exists
- project context pack, when triggered by the API
