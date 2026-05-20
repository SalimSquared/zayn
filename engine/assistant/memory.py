"""Conversation and document workspace memory helpers."""

from __future__ import annotations

import logging
from typing import Any

from engine.assistant.providers import (
    AssistantConfigurationError,
    AssistantGenerationError,
    generate_chat_response,
    get_assistant_status,
)
from engine.storage import artifact_store, conversation_store, learning_trace_store, task_store, workspace_memory

logger = logging.getLogger("zayn.memory")

SUMMARY_THRESHOLD = 12
RECENT_MESSAGE_LIMIT = 10


def _message_lines(messages: list[dict[str, Any]]) -> str:
    lines: list[str] = []
    for message in messages:
        role = message.get("role", "user").title()
        content = (message.get("content") or "").strip()
        if content:
            lines.append(f"{role}: {content}")
    return "\n\n".join(lines)


def heuristic_conversation_summary(conversation: dict[str, Any]) -> str:
    messages = conversation.get("messages") or []
    user_questions = [
        (m.get("content") or "").strip()
        for m in messages
        if m.get("role") == "user" and (m.get("content") or "").strip()
    ]
    assistant_points = [
        (m.get("content") or "").strip().split("\n")[0]
        for m in messages
        if m.get("role") == "assistant" and (m.get("content") or "").strip()
    ]
    parts = [
        "## Thread focus",
        conversation.get("title") or "Document conversation",
        "",
        "## User's main questions",
        "\n".join(f"- {q[:180]}" for q in user_questions[-5:]) or "- None yet.",
        "",
        "## Key conclusions",
        "\n".join(f"- {p[:180]}" for p in assistant_points[-5:]) or "- None yet.",
        "",
        "## Next useful step",
        "- Continue from the latest unresolved question in this thread.",
    ]
    return "\n".join(parts)


async def summarize_conversation(
    conversation: dict[str, Any],
    *,
    force: bool = False,
) -> dict[str, Any]:
    if not force and not conversation_store.needs_summary(conversation, SUMMARY_THRESHOLD):
        return conversation

    status = get_assistant_status()
    messages = conversation.get("messages") or []
    system_prompt = """You summarize Zayn document-study conversations for future continuity.
Create compact Markdown with these sections:
- Thread focus
- User's main questions
- Key conclusions/explanations
- Concepts/terms clarified
- Unresolved questions
- Artifacts/notes created
- Learning needs or weak points noticed
- Next useful step

Do not invent facts, citations, or sources. Do not include API keys. Do not
quote or reveal private learning-profile content. Summarize only what appears
in the conversation."""
    user_prompt = f"""Conversation title: {conversation.get('title') or 'New chat'}
Document id: {conversation.get('document_id')}

Previous summary, if any:
---
{conversation.get('summary') or ''}
---

Conversation messages:
---
{_message_lines(messages)}
---

Write the updated compact memory summary."""

    summary = ""
    if status.get("configured"):
        try:
            summary = await generate_chat_response(system_prompt, user_prompt)
        except (AssistantConfigurationError, AssistantGenerationError):
            logger.exception("Conversation memory summarization failed")
    if not summary:
        summary = heuristic_conversation_summary(conversation)
    return conversation_store.update_conversation_summary(
        conversation["document_id"],
        conversation["id"],
        summary=summary,
        memory_items=conversation.get("memory_items") or [],
    ) or conversation


def build_workspace_memory(document_id: str) -> dict[str, Any]:
    conversations = conversation_store.list_conversations(document_id, ensure_default=False)
    artifacts = artifact_store.list_artifacts(document_id)
    trace = learning_trace_store.get_trace(document_id)
    weak_points = [
        item for item in trace.get("weak_points", [])
        if item.get("status") == "open" and item.get("mastery") != "solid"
    ]
    queued_drills = [
        item for item in trace.get("drill_items", [])
        if item.get("status") in {"queued", "missed"}
    ]
    open_tasks = task_store.list_tasks(document_id=document_id, open_only=True)

    lines = [
        "## Document Summary",
        "This workspace memory is built from Zayn conversation summaries and saved artifacts.",
        "",
        "## Important Conversations",
    ]
    if conversations:
        for conv in conversations[:12]:
            title = conv.get("title") or "New chat"
            summary = (conv.get("summary") or "Summary pending.").strip()
            lines.extend([f"- **{title}** (`{conv.get('id')}`): {summary.splitlines()[0][:220]}"])
    else:
        lines.append("- No conversations yet.")

    lines.extend(["", "## Artifacts Created"])
    if artifacts:
        for artifact in artifacts[:20]:
            lines.append(
                f"- {artifact.get('type') or artifact.get('artifact_type')}: "
                f"{artifact.get('title') or 'Untitled'} (`{artifact.get('id')}`)"
            )
    else:
        lines.append("- No artifacts yet.")

    lines.extend(["", "## Open Weak Points"])
    if weak_points:
        for item in weak_points[:10]:
            lines.append(f"- {item.get('title')}: {item.get('description', '')[:180]}")
    else:
        lines.append("- No open weak points.")

    lines.extend(["", "## Drill Queue"])
    lines.append(f"- Queued or missed drills: {len(queued_drills)}")

    lines.extend(["", "## Open Tasks And Follow-ups"])
    if open_tasks:
        for task in open_tasks[:10]:
            lines.append(
                f"- {task.get('title')} ({task.get('kind', 'task')}, "
                f"{task.get('priority', 'normal')})"
            )
    else:
        lines.append("- No open document-linked tasks.")

    items = []
    for conv in conversations[:12]:
        if conv.get("summary"):
            items.append(workspace_memory.memory_item(
                item_type="insight",
                text=f"{conv.get('title')}: {str(conv.get('summary')).splitlines()[0][:240]}",
                source_conversation_id=conv.get("id"),
            ))
    for artifact in artifacts[:20]:
        items.append(workspace_memory.memory_item(
            item_type="artifact",
            text=f"{artifact.get('title') or 'Untitled'} ({artifact.get('type') or artifact.get('artifact_type')})",
            source_conversation_id=artifact.get("conversation_id"),
            source_message_ids=artifact.get("source_message_ids") or [],
        ))
    for weak in weak_points[:10]:
        items.append(workspace_memory.memory_item(
            item_type="weak_point",
            text=f"{weak.get('title')}: {weak.get('description', '')[:200]}",
            source_conversation_id=weak.get("source_conversation_id"),
            source_message_ids=weak.get("source_message_ids") or [],
        ))
    for task in open_tasks[:10]:
        items.append(workspace_memory.memory_item(
            item_type="todo",
            text=f"{task.get('title')} ({task.get('kind', 'task')})",
            source_conversation_id=task.get("conversation_id"),
            source_message_ids=task.get("source_message_ids") or [],
        ))
    return workspace_memory.save_workspace_memory(
        document_id,
        summary="\n".join(lines),
        memory_items=items,
    )
