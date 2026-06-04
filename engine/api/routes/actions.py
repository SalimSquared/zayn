"""Local actions and tasks API."""

from __future__ import annotations

import logging
from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from engine.actions.executor import execute_action
from engine.actions.registry import list_action_definitions
from engine.storage import activity_store, action_history_store, action_store, document_store, obsidian_workspace, task_store

logger = logging.getLogger("zayn.actions")

router = APIRouter(tags=["actions"])


class TaskCreateRequest(BaseModel):
    title: str
    description: str = ""
    kind: str = "task"
    status: str = "open"
    priority: str = "normal"
    due_date: Optional[str] = None
    reminder_at: Optional[str] = None
    document_id: Optional[str] = None
    conversation_id: Optional[str] = None
    source_message_ids: list[str] = []
    tags: list[str] = []
    metadata: dict[str, Any] = {}
    mirror_to_obsidian: bool = False


class TaskPatchRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    kind: Optional[str] = None
    status: Optional[str] = None
    priority: Optional[str] = None
    due_date: Optional[str] = None
    reminder_at: Optional[str] = None
    document_id: Optional[str] = None
    conversation_id: Optional[str] = None
    source_message_ids: Optional[list[str]] = None
    tags: Optional[list[str]] = None
    metadata: Optional[dict[str, Any]] = None
    mirror_to_obsidian: Optional[bool] = None


class ActionProposalRequest(BaseModel):
    type: str = "create_task"
    title: str
    description: str = ""
    payload: dict[str, Any] = {}
    source: dict[str, Any] = {}
    requires_confirmation: bool = True


class ActionPatchRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    payload: Optional[dict[str, Any]] = None
    source: Optional[dict[str, Any]] = None


class ActionHistoryRecordRequest(BaseModel):
    planId: str = ""
    actionId: str = ""
    actionTitle: str = ""
    source: str = "system"
    surface: str = ""
    safety: str = ""
    decision: str = ""
    status: str = "planned"
    summary: str = ""
    userInputPreview: str = ""
    resultPreview: str = ""
    createdAt: str = ""
    completedAt: str = ""
    requiresConfirmation: bool = False
    blockedReason: str = ""


class ActionPermissionSettingsRequest(BaseModel):
    readOnlyAutoRun: Optional[bool] = None
    navigationAutoRun: Optional[bool] = None
    ttsRequiresConfirmation: Optional[bool] = None
    localTaskWritesRequireConfirmation: Optional[bool] = None
    obsidianWritesRequireApply: Optional[bool] = None
    projectMemoryRequiresConfirmation: Optional[bool] = None
    externalActionsEnabled: Optional[bool] = None
    voiceTranscriptRequiresPreview: Optional[bool] = None
    storeActionHistory: Optional[bool] = None
    storeCommandTextPreview: Optional[bool] = None
    storeFullVoiceTranscript: Optional[bool] = None


def _mirror_tasks(tasks: list[dict[str, Any]], document_id: str | None = None) -> None:
    try:
        obsidian_workspace.mirror_global_tasks(tasks)
        if document_id:
            document = document_store.get_manifest_entry(document_id)
            if document:
                obsidian_workspace.mirror_document_tasks(document, tasks)
    except Exception:  # noqa: BLE001
        logger.exception("Failed to mirror tasks to Obsidian")


def _mirror_activity() -> None:
    try:
        obsidian_workspace.mirror_activity(activity_store.list_activity(limit=100))
    except Exception:  # noqa: BLE001
        logger.exception("Failed to mirror activity to Obsidian")


def _task_payload(payload: TaskCreateRequest | TaskPatchRequest) -> dict[str, Any]:
    return payload.model_dump(exclude_unset=True, exclude={"mirror_to_obsidian"})


@router.get("/tasks")
def list_tasks(
    status: Optional[str] = None,
    document_id: Optional[str] = None,
    open_only: bool = False,
    kind: Optional[str] = None,
) -> dict:
    return {
        "status": "ok",
        "tasks": task_store.list_tasks(
            status=status,
            document_id=document_id,
            open_only=open_only,
            kind=kind,
        ),
    }


@router.get("/tasks/summary")
def get_task_summary() -> dict:
    return {"status": "ok", "summary": task_store.task_summary()}


@router.post("/tasks")
def create_task(payload: TaskCreateRequest) -> dict:
    task = task_store.create_task(**_task_payload(payload))
    activity_store.record_activity(
        event_type="task_created",
        title=f"Task created: {task.get('title')}",
        description=task.get("description") or "",
        source={
            "document_id": task.get("document_id"),
            "conversation_id": task.get("conversation_id"),
            "message_ids": task.get("source_message_ids") or [],
            "task_id": task.get("id"),
        },
        metadata={"kind": task.get("kind"), "priority": task.get("priority")},
        status="completed",
    )
    if payload.mirror_to_obsidian:
        _mirror_tasks(task_store.list_tasks(), task.get("document_id"))
    _mirror_activity()
    return {"status": "ok", "task": task}


@router.get("/tasks/{task_id}")
def get_task(task_id: str) -> dict:
    task = task_store.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    return task


@router.patch("/tasks/{task_id}")
def update_task(task_id: str, payload: TaskPatchRequest) -> dict:
    task = task_store.update_task(task_id, _task_payload(payload))
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    if task.get("status") == "completed":
        activity_store.record_activity(
            event_type="task_completed",
            title=f"Task completed: {task.get('title')}",
            source={"document_id": task.get("document_id"), "conversation_id": task.get("conversation_id"), "task_id": task.get("id")},
            status="completed",
        )
    if payload.mirror_to_obsidian:
        _mirror_tasks(task_store.list_tasks(), task.get("document_id"))
    _mirror_activity()
    return {"status": "ok", "task": task}


@router.post("/tasks/{task_id}/complete")
def complete_task(task_id: str) -> dict:
    task = task_store.complete_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    activity_store.record_activity(
        event_type="task_completed",
        title=f"Task completed: {task.get('title')}",
        source={"document_id": task.get("document_id"), "conversation_id": task.get("conversation_id"), "task_id": task.get("id")},
        status="completed",
    )
    _mirror_activity()
    return {"status": "ok", "task": task}


@router.post("/tasks/{task_id}/reopen")
def reopen_task(task_id: str) -> dict:
    task = task_store.reopen_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    activity_store.record_activity(
        event_type="task_created",
        title=f"Task reopened: {task.get('title')}",
        source={"document_id": task.get("document_id"), "conversation_id": task.get("conversation_id"), "task_id": task.get("id")},
        status="completed",
    )
    _mirror_activity()
    return {"status": "ok", "task": task}


@router.post("/tasks/clear-completed")
def clear_completed_tasks() -> dict:
    archived = task_store.archive_completed_tasks()
    if archived:
        activity_store.record_activity(
            event_type="task_completed",
            title=f"Archived {len(archived)} completed task{'s' if len(archived) != 1 else ''}",
            metadata={"archived_count": len(archived)},
            status="completed",
        )
        _mirror_activity()
    return {"status": "ok", "archived_count": len(archived), "tasks": archived}


@router.delete("/tasks/{task_id}")
def delete_task(task_id: str) -> dict:
    task = task_store.get_task(task_id)
    deleted = task_store.delete_task(task_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Task not found.")
    _mirror_tasks(task_store.list_tasks(), task.get("document_id") if task else None)
    return {"status": "ok", "deleted": task_id}


@router.get("/actions")
def list_actions(status: Optional[str] = None, document_id: Optional[str] = None) -> dict:
    return {
        "status": "ok",
        "definitions": list_action_definitions(),
        "actions": action_store.list_actions(status=status, document_id=document_id),
    }


@router.get("/actions/history")
def list_action_history(limit: int = 50) -> dict:
    return {
        "status": "ok",
        "records": action_history_store.list_history(limit=limit),
        "permissions": action_history_store.get_permission_settings(),
        "locked_rules": action_history_store.locked_rules(),
    }


@router.post("/actions/history")
def append_action_history(payload: ActionHistoryRecordRequest) -> dict:
    return {
        "status": "ok",
        **action_history_store.append_history(payload.model_dump()),
    }


@router.delete("/actions/history")
def clear_action_history() -> dict:
    return {
        "status": "ok",
        **action_history_store.clear_history(),
    }


@router.get("/actions/permissions")
def get_action_permissions() -> dict:
    return {
        "status": "ok",
        "permissions": action_history_store.get_permission_settings(),
        "locked_rules": action_history_store.locked_rules(),
    }


@router.put("/actions/permissions")
def update_action_permissions(payload: ActionPermissionSettingsRequest) -> dict:
    return {
        "status": "ok",
        "permissions": action_history_store.save_permission_settings(payload.model_dump(exclude_unset=True)),
        "locked_rules": action_history_store.locked_rules(),
    }


@router.post("/actions/propose")
def propose_action(payload: ActionProposalRequest) -> dict:
    action = action_store.create_action(
        action_type=payload.type,
        title=payload.title,
        description=payload.description,
        payload=payload.payload,
        source=payload.source,
        requires_confirmation=payload.requires_confirmation,
    )
    activity_store.record_activity(
        event_type="action_proposed",
        title=f"Action proposed: {action.get('title')}",
        description=action.get("description") or "",
        source={**(action.get("source") or {}), "action_id": action.get("id")},
        metadata={"action_type": action.get("type")},
        status="pending",
    )
    _mirror_activity()
    return {"status": "ok", "action": action}


@router.get("/actions/{action_id}")
def get_action(action_id: str) -> dict:
    action = action_store.get_action(action_id)
    if not action:
        raise HTTPException(status_code=404, detail="Action not found.")
    return action


@router.patch("/actions/{action_id}")
def update_action(action_id: str, payload: ActionPatchRequest) -> dict:
    action = action_store.update_action(action_id, payload.model_dump(exclude_unset=True))
    if not action:
        raise HTTPException(status_code=404, detail="Action not found.")
    return {"status": "ok", "action": action}


@router.post("/actions/{action_id}/confirm")
def confirm_action(action_id: str) -> dict:
    action = action_store.get_action(action_id)
    if not action:
        raise HTTPException(status_code=404, detail="Action not found.")
    if action.get("status") == "completed":
        return {"status": "ok", "action": action, "result": action.get("result")}
    if action.get("status") == "canceled":
        raise HTTPException(status_code=400, detail="Canceled actions cannot be confirmed.")
    action_store.update_action(action_id, {"status": "confirmed", "error": None})
    activity_store.record_activity(
        event_type="action_confirmed",
        title=f"Action confirmed: {action.get('title')}",
        source={**(action.get("source") or {}), "action_id": action_id},
        metadata={"action_type": action.get("type")},
        status="pending",
    )
    try:
        result = execute_action(action)
    except Exception as exc:  # noqa: BLE001
        failed = action_store.update_action(action_id, {"status": "failed", "error": str(exc)})
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    completed = action_store.update_action(action_id, {"status": "completed", "result": result})
    event_type = "action_completed"
    if action.get("type") == "create_apple_reminder":
        event_type = "reminder_created"
    elif action.get("type") == "create_calendar_event":
        event_type = "calendar_event_created"
    activity_store.record_activity(
        event_type=event_type,
        title=f"{completed.get('label') if completed else 'Action'} completed: {action.get('title')}",
        description=action.get("description") or "",
        source={**(action.get("source") or {}), "action_id": action_id},
        metadata={"action_type": action.get("type"), "result_keys": list((result or {}).keys())},
        status="completed",
    )
    if isinstance(result, dict) and result.get("task"):
        task = result["task"]
        activity_store.record_activity(
            event_type="task_created",
            title=f"Task created: {task.get('title')}",
            description=task.get("description") or "",
            source={
                "document_id": task.get("document_id"),
                "conversation_id": task.get("conversation_id"),
                "message_ids": task.get("source_message_ids") or [],
                "task_id": task.get("id"),
                "action_id": action_id,
            },
            metadata={"kind": task.get("kind"), "priority": task.get("priority")},
            status="completed",
        )
    document_id = (action.get("source") or {}).get("document_id") or (action.get("payload") or {}).get("document_id")
    if (action.get("payload") or {}).get("mirror_to_obsidian"):
        _mirror_tasks(task_store.list_tasks(), document_id)
    _mirror_activity()
    return {"status": "ok", "action": completed, "result": result}


@router.post("/actions/{action_id}/cancel")
def cancel_action(action_id: str) -> dict:
    action = action_store.cancel_action(action_id)
    if not action:
        raise HTTPException(status_code=404, detail="Action not found.")
    activity_store.record_activity(
        event_type="action_canceled",
        title=f"Action canceled: {action.get('title')}",
        source={**(action.get("source") or {}), "action_id": action_id},
        metadata={"action_type": action.get("type")},
        status="canceled",
    )
    _mirror_activity()
    return {"status": "ok", "action": action}
