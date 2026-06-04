# Project Memory

Zayn project memory is a structured continuity layer for one project. It is separate from Salim's general personal context and separate from source evidence.

Project memory objects live in App Support:

`~/Library/Application Support/com.zayn/data/projects/{project_id}/memory_objects.json`

Pending proposals live beside them:

`~/Library/Application Support/com.zayn/data/projects/{project_id}/memory_proposals.json`

## Review Flow

Zayn does not silently rewrite project memory. A project chat can produce a memory proposal, but the user must review it and accept or reject it.

Accepted memory is mirrored into `03 Projects/{Project}/Working Memory.md` using managed sections. User edits outside those sections are preserved.

## Memory Is Not Evidence

Project memory guides continuity, active questions, and planning. Source notes, parsed document segments, and source excerpts remain the evidence.

## LLM Refinement

If Knowledge Weaving / DeepSeek is configured, Zayn can refine memory proposals with a structured JSON LLM call. The fallback heuristic still works without any provider.

The UI labels proposals as `LLM-refined` or `Heuristic`.

## Current Limits

The heuristic extractor catches explicit "remember this" statements, open questions, distinctions, and project-level claims, but it is intentionally conservative.
