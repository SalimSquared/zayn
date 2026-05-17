# Zayn Learning Profiles

Zayn can read private Markdown files that describe how Salim learns and studies.
These files stay local and guide Zayn silently.

## Profile Files

Supported profiles:

| Profile | Filename | Purpose |
| --- | --- | --- |
| Deep Learning | `deeplearning.md` | How Zayn should help with deep understanding, weak-link repair, structure, and active recall. |
| Academic Study | `academicstudy.md` | How Zayn should help with study workflows, academic framing, notes, sources, and review. |

Recommended folder:

```text
~/Zayn Vault/Zayn System/Learning Profiles/
  deeplearning.md
  academicstudy.md
```

Zayn also auto-detects these files in the vault root, App Support
`learning_profiles/`, and the repo root during development.

## How Zayn Uses Profiles

Profiles are not UI modes. They are not buttons. Zayn injects the selected
profile into the assistant system prompt as private orientation:

- shape reasoning and examples
- choose pacing and level of challenge
- infer whether the user needs explanation, drilling, notes, source-checking,
  or a listenable lecture
- avoid rigid templates unless the user asks for structure

If the profile conflicts with truthfulness or source limits, truthfulness wins.
Zayn should not fabricate citations or pretend to have sources it does not have.

## Learning Lens Per Document

Each document can have a selected learning lens:

- Deep Learning
- Academic Study

If a document has no selected lens, Zayn uses the default profile from Settings.
The selected lens is stored locally under App Support and recorded in Obsidian
conversation frontmatter as:

```yaml
learning_profile: deep_learning
```

The full profile text is not copied into conversation notes.

## Privacy

Learning profiles are local Markdown files. The app reads them locally and sends
the selected profile content only as part of the LLM request needed to answer a
question. Zayn does not expose the full profile text in the UI.

## Future Profiles

Future missions can add more profiles, profile composition, and document-type
defaults. For now, the two-profile system keeps the workflow simple and avoids
turning learning style into another dashboard.
