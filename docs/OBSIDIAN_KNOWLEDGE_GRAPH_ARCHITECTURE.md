# Obsidian Knowledge Graph Architecture

This document describes the Zayn Obsidian integration model as of the Obsidian Mission rebuild (2026-05).

---

## Why Generic `Source.md` Was Removed

The old system created a generic `Source.md` file inside a `Documents/{title}/` folder when a PDF was imported. This caused several problems:

1. `[[Source]]` was a dead link — Obsidian treated it as an uncreated note, not the actual PDF
2. The source was not a real node in the Obsidian graph
3. Every document produced identical, meaningless `Source.md` filenames
4. Concept notes could not link back to the source meaningfully

---

## Canonical Source Note Architecture (Source Pack Model)

When a PDF is imported, Zayn creates a **source pack**. See `docs/OBSIDIAN_SOURCE_PACKS.md` for full details.

```
{vault}/01 Sources/{Clean Title}/                       ← companion folder (no .pdf)
{vault}/01 Sources/{Clean Title}/{Clean Title}.md       ← source hub INSIDE folder
{vault}/01 Sources/{Clean Title}/Notes/                 ← lazy
{vault}/01 Sources/{Clean Title}/Glossaries/            ← lazy
{vault}/01 Sources/{Clean Title}/Conversations/         ← lazy
{vault}/01 Sources/{Clean Title}/PDF/                   ← lazy
{vault}/01 Sources/{Clean Title}/Reading Map.md         ← lazy, only with content
```

`{Clean Title}` strips the `.pdf` extension and normalizes underscores via `clean_source_title()`.

### Source Hub Template (Current)

```markdown
---
type: source
source_type: pdf
status: reading
created_by: Zayn
zayn_document_id: doc_...
original_file_name: Document Title.pdf
source_file: PDF/Document Title.pdf
tags:
  - source/pdf
  - zayn/source
---

# Document Title

Original PDF: [[Document Title.pdf]]

## Why This Source Matters
Zayn has not written a source overview yet.

## Main Argument
Zayn has not generated a full source summary yet.

## Notes From This Source
<!-- ZAYN:NOTES_CREATED_START -->
<!-- ZAYN:NOTES_CREATED_END -->

## Glossaries From This Source
<!-- ZAYN:GLOSSARIES_START -->
<!-- ZAYN:GLOSSARIES_END -->

## Knowledge Links
<!-- ZAYN:KNOWLEDGE_LINKS_START -->
<!-- ZAYN:KNOWLEDGE_LINKS_END -->

## Open Questions
<!-- ZAYN:QUESTIONS_START -->
<!-- ZAYN:QUESTIONS_END -->
```

### Why This Works

- Source hub lives inside its own folder — clean vault structure, no hanging sibling notes
- `[[Document Title]]` resolves correctly — Obsidian matches by filename regardless of depth
- Human-readable placeholders instead of empty managed sections
- Lazy subfolders — vault stays clean until content exists
- Managed sections updated without overwriting user edits

---

## Frontmatter Source Property Rules

**Bad (old behavior):**
```yaml
source: "[[The Flogged Imam]]"
```

**Good (new behavior):**
```yaml
source: The Flogged Imam
source_note: The Flogged Imam
```

Body text can still use wikilinks:
```md
Source: [[The Flogged Imam]]
```

This ensures YAML frontmatter is clean and parseable by Obsidian and other tools without escaped bracket syntax.

---

## Universal Knowledge Layer

Universal concepts, terms, and people should not be trapped inside one PDF's folder. They live in:

```
{vault}/02 Knowledge/Terms/        ← Islamic/scholarly terms (Fiqh, Fatwa, Bay'a…)
{vault}/02 Knowledge/Concepts/     ← Ideas, frameworks, arguments
{vault}/02 Knowledge/Claims/       ← Specific claims and propositions
{vault}/02 Knowledge/Questions/    ← Research questions
{vault}/02 Knowledge/People/       ← Historical figures
{vault}/02 Knowledge/Frameworks/   ← Analytical frameworks
{vault}/02 Knowledge/Bridges/      ← Cross-source connections
```

### Seed Note Template (Term)

```yaml
---
type: term
status: seed
created_by: Zayn
aliases:
  - fiqh
  - Islamic jurisprudence
  - فقه
tags:
  - knowledge/term
  - zayn/weaved
---

# Fiqh

## Plain Meaning
Fiqh — definition to be expanded.

## Seen in Sources
<!-- ZAYN:SEEN_IN_SOURCES_START -->
- [[The Flogged Imam]] — fiqh appears as a legal-religious authority concept.
<!-- ZAYN:SEEN_IN_SOURCES_END -->

## Related
<!-- ZAYN:RELATED_START -->
<!-- ZAYN:RELATED_END -->
```

---

## Vault Index

**Location:** `engine/knowledge_weaving/vault_index.py`

The Vault Index scans all `.md` files in the configured vault and builds `VaultIndexEntry` objects:

```python
@dataclass
class VaultIndexEntry:
    title: str
    path: str          # relative to vault root
    note_type: str     # from frontmatter `type:`
    aliases: list[str] # from frontmatter `aliases:`
    tags: list[str]
    outlinks: list[str]
    excerpt: str
    modified_at: str
```

**Key functions:**
- `build_vault_index()` — scans vault, returns all entries
- `find_note_by_title(title, entries)` — exact + case-insensitive lookup
- `find_note_by_alias(alias, entries)` — alias lookup
- `check_link_exists(wikilink, entries)` — checks `[[wikilink]]` exists, returns `(found, entry)`

The index can be cached at `~/Library/Application Support/com.zayn/data/obsidian/vault_index.json`.

---

## Knowledge Registry

**Location:** `engine/knowledge_weaving/knowledge_registry.py`  
**Storage:** `~/Library/Application Support/com.zayn/data/obsidian/knowledge_registry.json`

Tracks canonical universal notes. Prevents duplicates and normalizes spelling/transliteration.

```json
{
  "fiqh": {
    "canonical_title": "Fiqh",
    "path": "02 Knowledge/Terms/Fiqh.md",
    "type": "term",
    "aliases": ["fiqh", "Islamic jurisprudence", "فقه"]
  }
}
```

**Key functions:**
- `get_canonical(term)` — looks up by key or alias (case-insensitive)
- `register_note(title, path, note_type, aliases)` — adds/updates registry entry
- `update_registry_from_vault(entries)` — rebuilds registry from vault scan
- `list_registry()` — returns full registry dict

---

## Missing Link Resolver

**Location:** `engine/knowledge_weaving/link_resolver.py`

After DeepSeek generates a note, the resolver parses every `[[wikilink]]` and classifies it:

| Classification | Meaning |
|---|---|
| `use_existing` | Note found in vault or registry — reuse it |
| `create_seed_note` | Missing, high-confidence term → create seed note |
| `queue` | Missing but uncertain → add to weaving queue |
| `leave_unresolved` | Missing but low-importance → leave as dead link |
| `reject` | Too vague or short to be a useful note |

**Resolution order:**
1. Check Knowledge Registry (canonical)
2. Check Vault Index — exact title match
3. Check Vault Index — alias match
4. Classify missing link by type, scope, and importance

**Example:**
```python
result = resolve_link("fiqh", index_entries=vault_entries)
# → LinkResolutionResult(
#     raw_link="fiqh",
#     canonical_title="Fiqh",
#     exists=True,
#     recommended_action="use_existing",
#     existing_path="02 Knowledge/Terms/Fiqh.md"
# )
```

---

## Create Note Idempotency

**Problem:** Pressing "Create Note" twice created duplicate files (`Fiqh.md`, `Fiqh 2.md`, etc.).

**Fix:** Plans now have a `status` field in the saved JSON:
- `previewed` — generated but not applied
- `applied` — note written successfully
- `queued` — added to weaving queue
- `failed` — error during apply

When `status == "applied"` and a second apply is requested, the backend returns:
```json
{
  "status": "already_applied",
  "already_applied": true,
  "created_files": ["...path to existing note..."]
}
```

The frontend shows "Already applied — no duplicate created" and disables the apply buttons.

---

## Preview / Apply Workflow

**Preview (`POST /knowledge-weaving/preview`):**
1. Call DeepSeek with structured JSON prompt
2. Run link resolver on generated markdown
3. Resolve all `[[wikilinks]]` — classify as existing/missing/vague
4. Return `resolved_links` and `missing_note_plans`
5. Save plan with `status: previewed`

**Apply (`POST /knowledge-weaving/apply`):**
1. Check `plan.status` — return `already_applied` if `applied`
2. Ensure source note and companion folder exist (`ensure_document_workspace`)
3. Write the main note
4. If `create_note_and_update_maps`: update source note and reading map managed sections
5. Process `missing_link_actions`:
   - `create_seed_note` → write seed note + register in Knowledge Registry
   - `queue` → add to weaving queue
6. Update existing universal notes' "Seen in Sources" sections for linked notes
7. Mark plan as `applied` with created file paths

---

## Migration Plan for Old `Source.md` Files

Old documents have:
```
{vault}/Documents/{Title}/Source.md
```

New documents create:
```
{vault}/01 Sources/{Title}.md
{vault}/01 Sources/{Title}/...
```

**Automatic migration** is intentionally NOT done — user notes inside old `Documents/` folders must not be overwritten or deleted without explicit confirmation.

**What Zayn does:**
- New documents always use the `01 Sources/` structure
- Old `Documents/{Title}/Source.md` files remain unchanged
- `_source_note_excerpts()` checks new location first, then falls back to old for reading
- Delete (`delete_document_workspace`) cleans up both old and new structures

**Recommended manual migration:**
1. Open Obsidian
2. For each PDF in `Documents/`, move `Source.md` content to a new `01 Sources/{Title}.md`
3. Move subfolders (Notes, Glossaries, etc.) to `01 Sources/{Title}/`
4. Update any links from `[[Source]]` to `[[{Title}]]`

---

## The `[[fiqh]]` Example — End to End

Given a note containing `[[fiqh]]` when no `Fiqh.md` exists:

1. **Preview**: Link resolver detects `[[fiqh]]` → `likely_type=term`, `scope=global`, `recommended_action=create_seed_note`
2. **UI**: Preview modal shows "Missing links" section with checkbox for "Fiqh — term — 02 Knowledge/Terms/Fiqh.md"
3. **Apply**: User checks the checkbox → `missing_link_actions: {"Fiqh": "create_seed_note"}`
4. **Backend**: Creates `02 Knowledge/Terms/Fiqh.md` with seed template, registers in Knowledge Registry
5. **Next time**: `check_link_exists("fiqh")` returns `True` — no duplicate created
6. **Enrichment**: If another PDF references fiqh, the existing `Fiqh.md` gets its "Seen in Sources" section updated

---

## File Map

| File | Role |
|---|---|
| `engine/storage/obsidian_workspace.py` | Source note + companion folder creation/deletion |
| `engine/knowledge_weaving/vault_index.py` | Vault scanning, alias lookup, link existence check |
| `engine/knowledge_weaving/knowledge_registry.py` | Canonical concept registry |
| `engine/knowledge_weaving/link_resolver.py` | Wikilink classification and resolution |
| `engine/knowledge_weaving/note_templates.py` | Seed note templates, frontmatter builder |
| `engine/knowledge_weaving/obsidian_writer.py` | Plan save/load, managed section writes, idempotency |
| `engine/knowledge_weaving/service.py` | Preview + apply orchestration |
| `engine/knowledge_weaving/prompt_builder.py` | DeepSeek system prompt + user prompt builder |
| `apps/web/src/components/KnowledgeWeaveModal.tsx` | Preview UI, link resolution display, success state |
