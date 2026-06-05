from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


InstructionMode = Literal["generated", "exact"]
ProjectStatus = Literal["active", "archived"]
ProjectMemoryType = Literal[
    "project_brief",
    "current_understanding",
    "distinction",
    "claim",
    "open_question",
    "decision",
    "source_role",
    "term_to_track",
    "concept_to_track",
    "output_goal",
    "user_preference",
    "caution",
    "todo",
]
ProjectMemoryStatus = Literal["active", "tentative", "contradicted", "outdated", "archived"]
ProjectMemoryConfidence = Literal["high", "medium", "low"]
ProjectMemorySource = Literal[
    "user_explicit",
    "assistant_inference",
    "conversation",
    "source_intake",
    "note_weaving",
    "manual",
]
ProjectMemoryProposalStatus = Literal["pending", "accepted", "rejected", "partially_accepted", "archived"]
ProjectSourceRole = Literal[
    "core",
    "supporting",
    "background",
    "counterargument",
    "primary_text",
    "reference",
    "user_note",
    "unclassified",
]
ProjectWeaveDestination = Literal[
    "auto",
    "source_local_note",
    "source_glossary",
    "project_synthesis",
    "project_question",
    "project_output",
    "universal_knowledge",
]


class ProjectSourceSummary(BaseModel):
    document_id: str
    title: str
    original_filename: str
    file_type: str
    stored_source_path: str = ""
    source_type: str
    page_count: int | None = None
    parser: str | None = None
    segment_count: int | None = None
    detected_author: str = ""
    short_description: str = ""
    source_role: ProjectSourceRole | str = "core"
    rough_topic: str = ""
    key_terms: list[str] = Field(default_factory=list)
    source_note_path: str = ""
    project_source_path: str = ""
    created_at: str = ""
    updated_at: str = ""


class ZaynProject(BaseModel):
    project_id: str
    title: str
    slug: str
    description: str = ""
    purpose_raw: str = ""
    instructions_mode: InstructionMode = "exact"
    instructions: str = ""
    status: ProjectStatus = "active"
    vault_path: str = ""
    project_note_path: str = ""
    instructions_path: str = ""
    sources_index_path: str = ""
    working_memory_path: str = ""
    project_map_path: str = ""
    context_pack_path: str = ""
    active_question: str = ""
    source_ids: list[str] = Field(default_factory=list)
    source_summaries: list[ProjectSourceSummary] = Field(default_factory=list)
    source_intake_summaries: list[ProjectSourceSummary] = Field(default_factory=list)
    created_at: str
    updated_at: str


class CreateProjectRequest(BaseModel):
    title: str = Field(min_length=1, max_length=180)
    description: str = ""


class UpdateProjectRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=180)
    description: str | None = None
    purpose_raw: str | None = None
    active_question: str | None = None
    status: ProjectStatus | None = None


class LinkProjectSourceRequest(BaseModel):
    document_id: str


class GenerateProjectInstructionsRequest(BaseModel):
    purpose_raw: str = Field(min_length=1)
    mode: Literal["generated"] = "generated"


class SaveProjectInstructionsRequest(BaseModel):
    instructions: str = Field(min_length=1)
    purpose_raw: str = ""
    mode: InstructionMode


class ProjectInstructionsPreview(BaseModel):
    status: str
    project_id: str
    instructions: str
    generated: bool
    provider: str
    warning: str | None = None


class ProjectResponse(BaseModel):
    status: str
    project: ZaynProject


class ProjectListResponse(BaseModel):
    status: str
    projects: list[ZaynProject]


class ProjectMemorySourceRef(BaseModel):
    document_id: str | None = None
    source_title: str | None = None
    page: int | None = None
    segment_ids: list[str] = Field(default_factory=list)


class ProjectMemoryObject(BaseModel):
    memory_id: str
    project_id: str
    type: ProjectMemoryType
    content: str
    status: ProjectMemoryStatus = "active"
    confidence: ProjectMemoryConfidence = "medium"
    source: ProjectMemorySource = "manual"
    source_refs: list[ProjectMemorySourceRef] = Field(default_factory=list)
    conversation_id: str | None = None
    created_at: str
    updated_at: str
    last_used_at: str | None = None


class ProjectMemoryProposalItem(BaseModel):
    type: ProjectMemoryType
    content: str
    confidence: ProjectMemoryConfidence = "medium"
    status: ProjectMemoryStatus = "tentative"
    reason: str = ""
    source_refs: list[ProjectMemorySourceRef] = Field(default_factory=list)


class ProjectMemoryProposal(BaseModel):
    proposal_id: str
    project_id: str
    conversation_id: str | None = None
    created_from: Literal["conversation", "source_intake", "note_weaving", "manual"] = "manual"
    items: list[ProjectMemoryProposalItem] = Field(default_factory=list)
    status: ProjectMemoryProposalStatus = "pending"
    generation_method: Literal["heuristic", "llm_refined"] = "heuristic"
    summary: str = ""
    created_at: str
    updated_at: str


class ProjectMemoryResponse(BaseModel):
    status: str
    project_id: str
    memory: list[ProjectMemoryObject]


class ProjectMemoryProposalsResponse(BaseModel):
    status: str
    project_id: str
    proposals: list[ProjectMemoryProposal]


class CreateProjectMemoryProposalRequest(BaseModel):
    created_from: Literal["conversation", "source_intake", "note_weaving", "manual"] = "manual"
    conversation_id: str | None = None
    items: list[ProjectMemoryProposalItem] = Field(default_factory=list)


class UpdateProjectMemoryObjectRequest(BaseModel):
    content: str | None = None
    status: ProjectMemoryStatus | None = None
    confidence: ProjectMemoryConfidence | None = None


class UpdateProjectMemoryProposalRequest(BaseModel):
    items: list[ProjectMemoryProposalItem] | None = None
    status: ProjectMemoryProposalStatus | None = None


class ProjectSourceRoleRequest(BaseModel):
    source_role: ProjectSourceRole


class ProjectActiveQuestionRequest(BaseModel):
    active_question: str = ""


class ProjectMapPreviewRequest(BaseModel):
    focus: str = ""


class ProjectMapPreviewResponse(BaseModel):
    status: str
    project_id: str
    markdown: str
    warnings: list[str] = Field(default_factory=list)


class ProjectMapApplyRequest(BaseModel):
    markdown: str


class ProjectMapApplyResponse(BaseModel):
    status: str
    project_id: str
    project_map_path: str
    absolute_path: str | None = None


class ProjectToolRequest(BaseModel):
    term: str = ""
    source_ids: list[str] = Field(default_factory=list)
    question: str = ""
    user_goal: str = ""
    title_hint: str = ""
    conversation_id: str | None = None
    include_memory: bool = True
    include_knowledge: bool = True


class ProjectToolResponse(BaseModel):
    status: str
    project_id: str
    title: str
    markdown: str
    trace: dict = Field(default_factory=dict)
    research: dict = Field(default_factory=dict)


class ProjectSynthesisPreviewResponse(BaseModel):
    status: str
    project_id: str
    title: str
    destination_path: str
    markdown: str
    sources_used: list[ProjectSourceSummary] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    confidence: Literal["low", "medium", "high"] = "medium"
    proposed_updates: dict = Field(default_factory=dict)
    source_refs: list[dict] = Field(default_factory=list)
    body_preview: str = ""
    requires_apply: bool = True


class ProjectSynthesisApplyRequest(BaseModel):
    title: str
    destination_path: str
    markdown: str


class ProjectSynthesisApplyResponse(BaseModel):
    status: str
    project_id: str
    created_file: str | None = None
    updated_files: list[str] = Field(default_factory=list)
    already_exists: bool = False
    warnings: list[str] = Field(default_factory=list)


class ProjectContextPackResponse(BaseModel):
    status: str
    project_id: str
    context_pack: dict | None = None
    state: Literal["missing", "current", "stale"] = "missing"
