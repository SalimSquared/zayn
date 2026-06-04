# Project Knowledge Weaving

Project Knowledge Weaving lets a project chat answer or selected source context become a reviewed Obsidian note inside the right project layer.

## Destinations

When a weave request includes `project_id`, Zayn can preview these destinations:

- source-local note: `03 Projects/{Project}/Sources/{Source}/Notes/{Title}.md`
- source-local glossary: `03 Projects/{Project}/Sources/{Source}/Glossaries/{Title}.md`
- project synthesis: `03 Projects/{Project}/Syntheses/{Title}.md`
- project question: `03 Projects/{Project}/Questions/{Title}.md`
- project output: `03 Projects/{Project}/Outputs/{Title}.md`
- universal knowledge note: `02 Knowledge/...`

Folders are created lazily only when the note is applied.

## Apply Safety

Zayn previews the destination path and markdown before writing. Apply uses the same safe Obsidian path validation as normal Knowledge Weaving.

After apply, Zayn can update managed sections:

- `Project.md` for syntheses, questions, and outputs
- source hub notes for source-local notes/glossaries
- universal notes with `Seen in Projects` when the note is created in `02 Knowledge`

Zayn does not create global notes or project notes silently.
