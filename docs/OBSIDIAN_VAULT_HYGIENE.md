# Obsidian Vault Hygiene

Zayn now treats Obsidian as a learning surface, not an internal app database.

## Default Behavior

By default, Zayn writes only intentional learning outputs to the vault:

- `Documents/{Source}/Source.md`
- woven notes created through Knowledge Weaving
- artifacts/notes created deliberately by the user
- saved briefings only when the user explicitly saves them

Zayn does not create empty folders just in case. Artifact folders such as
`Lectures`, `Claim Maps`, `Summaries`, and `Drill Sets` appear only when that
kind of artifact actually exists.

## What Stays Outside Obsidian

These live in App Support instead:

`~/Library/Application Support/com.zayn/data/`

- raw conversation JSON
- workspace memory JSON
- activity logs
- task/action ledgers
- learning traces / drill queues
- weaving preview plans and queue JSON
- extracted parser JSON
- generated audio cache
- private learning profiles
- `working_with_salim.md`

This keeps the vault navigable and avoids random system files appearing beside
real notes.

## Optional Mirrors

Advanced mirror toggles exist in Settings → Export & Obsidian for users who
explicitly want raw system traces in the vault:

- conversations
- workspace memory
- activity
- tasks
- miss lists / drills
- weaving queue

These are off by default.

## Cleanup

Settings → Export & Obsidian includes:

- `Scan generated clutter`
- `Archive generated clutter`

The archive action moves known old generated files out of the vault into:

`~/Library/Application Support/com.zayn/data/obsidian_archive/{timestamp}/`

It targets old Zayn-generated clutter such as:

- `Zayn System/`
- `Zane/` or `Zane System/`
- old `Document.md`
- `Metadata.md`
- `Highlights.md`
- `Workspace Memory.md`
- `Miss List.md`
- `Tasks.md`
- raw `Conversations/`
- empty artifact subfolders

It archives rather than deletes.

## Source Folder Shape

A freshly imported document creates a clean folder:

```text
Documents/
  Source Title/
    Source.md
```

When the user creates things, they appear intentionally:

```text
Documents/
  Source Title/
    Source.md
    Notes/
      A Woven Note.md
    Glossaries/
      Source Glossary.md
    Artifacts/
      Lectures/
        Research Placement Lecture.md
```

## Private Context Files

Learning profiles and `working_with_salim.md` are loaded from App Support first.
Legacy vault locations still work as fallback, but the preferred location is:

```text
~/Library/Application Support/com.zayn/data/learning_profiles/
~/Library/Application Support/com.zayn/data/personal_context/
```
