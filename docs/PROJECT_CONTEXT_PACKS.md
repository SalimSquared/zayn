# Project Context Packs

Project context packs are local App Support JSON summaries used for broad project retrieval.

Path:

`~/Library/Application Support/com.zayn/data/projects/{project_id}/context_pack.json`

## Contents

A context pack includes:

- project title and purpose
- active question
- source summaries and source roles
- accepted memory objects
- key terms and concepts
- project map summary if present
- open questions
- `updated_at`

## Rules

Context packs are routing/context compression, not source evidence. They never replace source notes or parsed document segments.

Project chat marks context-pack use in the context trace when a pack is available.

## API

- `GET /projects/{project_id}/context-pack`
- `POST /projects/{project_id}/context-pack/rebuild`

States:

- `missing`
- `current`
- `stale`
