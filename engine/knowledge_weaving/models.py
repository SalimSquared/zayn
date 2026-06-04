"""Pydantic models for Zayn Knowledge Weaving."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


NoteType = Literal[
    "auto",
    "source_note",
    "reading_map",
    "source_glossary",
    "concept_note",
    "claim_note",
    "question_note",
    "bridge_note",
    "term_note",
    "conversation_distillation",
    "highlight_note",
]

DestinationHint = Literal[
    "auto",
    "document_notes",
    "document_glossary",
    "project_source_note",
    "project_source_glossary",
    "project_synthesis",
    "project_question",
    "project_output",
    "universal_knowledge",
    "knowledge_concepts",
    "knowledge_claims",
    "knowledge_questions",
    "knowledge_bridges",
]

ApplyMode = Literal["create_note", "create_note_and_update_maps", "queue_only"]


class WeaveSelectedContext(BaseModel):
    type: str = "reader_selection"
    text: str = ""
    document_id: str = ""
    segment_ids: list[str] = Field(default_factory=list)
    page_start: int | None = None
    page_end: int | None = None
    block_ids: list[str] = Field(default_factory=list)
    char_count: int = 0
    source_label: str = "Selected passage"


class CandidateVaultNote(BaseModel):
    title: str
    path: str
    note_type: str | None = None
    aliases: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    excerpt: str = ""
    reason: str = ""
    score: float = 0
    exists: bool = True


class WeaveLink(BaseModel):
    raw_text: str
    target_title: str
    intended_type: str = "unknown"
    scope: Literal["global", "document", "unknown"] = "unknown"
    importance: Literal["low", "medium", "high"] = "medium"
    should_exist: bool = False
    reason: str = ""


class WeaveMissingNotePlan(BaseModel):
    title: str
    note_type: str = "term"
    scope: Literal["global", "document"] = "global"
    path: str = ""
    seed_markdown: str = ""
    aliases: list[str] = Field(default_factory=list)


class LinkResolutionResult(BaseModel):
    raw_link: str
    canonical_title: str = ""
    exists: bool = False
    exists_via_alias: bool = False
    existing_path: str = ""
    likely_type: str = "unknown"
    scope: Literal["global", "document", "unknown"] = "unknown"
    importance: Literal["low", "medium", "high"] = "medium"
    recommended_action: Literal["use_existing", "create_seed_note", "queue", "leave_unresolved", "reject"] = "leave_unresolved"
    suggested_path: str = ""
    reason: str = ""


class WeaveRequest(BaseModel):
    project_id: str | None = None
    active_document_id: str | None = None
    document_id: str | None = None
    conversation_id: str | None = None
    message_id: str | None = None
    selected_context: WeaveSelectedContext | None = None
    user_note: str = ""
    note_type_hint: NoteType = "auto"
    destination_hint: DestinationHint = "auto"
    include_vault_candidates: bool = True
    allow_new_link_suggestions: bool = True


class WeaveDestination(BaseModel):
    scope: Literal["document", "knowledge", "system"] = "document"
    folder: str = "Notes"
    path: str


class WeaveLinkUsed(BaseModel):
    title: str
    path: str
    reason: str = ""


class WeaveNewLinkSuggestion(BaseModel):
    title: str
    suggested_type: str = "concept"
    reason: str = ""


class WeaveUpdate(BaseModel):
    target: str
    managed_section: str
    operation: str = "append_link"
    content: str


class WeaveValidationResult(BaseModel):
    ok: bool
    warnings: list[str] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)


class WeaveNotePlan(BaseModel):
    note_type: str
    note_type_reason: str = ""
    title: str
    destination: WeaveDestination
    source: dict[str, Any] = Field(default_factory=dict)
    existing_links_used: list[WeaveLinkUsed] = Field(default_factory=list)
    new_link_suggestions: list[WeaveNewLinkSuggestion] = Field(default_factory=list)
    markdown: str
    source_note_updates: list[WeaveUpdate] = Field(default_factory=list)
    reading_map_updates: list[WeaveUpdate] = Field(default_factory=list)
    links: list[WeaveLink] = Field(default_factory=list)
    missing_note_plans: list[WeaveMissingNotePlan] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    confidence: Literal["low", "medium", "high"] = "medium"
    requires_user_review: bool = True


class WeavePreviewResponse(BaseModel):
    status: str = "ok"
    plan_id: str
    document_id: str | None = None
    conversation_id: str | None = None
    message_id: str | None = None
    note_type: str
    title: str
    destination_path: str
    markdown: str
    existing_links_used: list[WeaveLinkUsed] = Field(default_factory=list)
    new_link_suggestions: list[WeaveNewLinkSuggestion] = Field(default_factory=list)
    proposed_updates: dict[str, list[WeaveUpdate]] = Field(default_factory=dict)
    validation: WeaveValidationResult
    warnings: list[str] = Field(default_factory=list)
    confidence: str = "medium"
    candidate_notes: list[CandidateVaultNote] = Field(default_factory=list)
    resolved_links: list[LinkResolutionResult] = Field(default_factory=list)
    missing_note_plans: list[WeaveMissingNotePlan] = Field(default_factory=list)


class ApplyWeaveRequest(BaseModel):
    plan_id: str
    apply_mode: ApplyMode = "create_note"
    confirm_overwrite: bool = False
    missing_link_actions: dict[str, str] = Field(default_factory=dict)


class ApplyWeaveResponse(BaseModel):
    status: str = "ok"
    plan_id: str
    apply_mode: ApplyMode
    created_files: list[str] = Field(default_factory=list)
    updated_files: list[str] = Field(default_factory=list)
    queued: bool = False
    warnings: list[str] = Field(default_factory=list)
    already_applied: bool = False
    created_seed_notes: list[str] = Field(default_factory=list)
