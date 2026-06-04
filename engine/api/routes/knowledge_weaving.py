"""Knowledge Weaving API routes."""

from __future__ import annotations

from fastapi import APIRouter, Body, HTTPException

from engine.knowledge_weaving import deepseek_client
from engine.knowledge_weaving.models import ApplyWeaveRequest, WeaveRequest
from engine.knowledge_weaving.service import (
    apply_weave_plan,
    get_plan,
    get_queue,
    preview_weave_note,
)
from engine.knowledge_weaving.obsidian_writer import list_plan_history

router = APIRouter(prefix="/knowledge-weaving", tags=["knowledge-weaving"])


@router.post("/preview")
async def preview_knowledge_weave(payload: WeaveRequest) -> dict:
    try:
        result = await preview_weave_note(payload)
        return result.model_dump()
    except deepseek_client.DeepSeekConfigurationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except deepseek_client.DeepSeekGenerationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"Knowledge Weaving failed: {exc}") from exc


@router.post("/apply")
def apply_knowledge_weave(payload: ApplyWeaveRequest = Body(...)) -> dict:
    try:
        return apply_weave_plan(payload).model_dump()
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"Could not apply Knowledge Weaving plan: {exc}") from exc


@router.get("/plans/{plan_id}")
def get_knowledge_weave_plan(plan_id: str) -> dict:
    plan = get_plan(plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Knowledge Weaving plan not found.")
    return plan


@router.get("/queue")
def get_knowledge_weaving_queue() -> dict:
    return {"status": "ok", "items": get_queue()}


@router.get("/history")
def get_knowledge_weaving_history(limit: int = 20) -> dict:
    clean_limit = max(1, min(limit, 50))
    return {"status": "ok", "items": list_plan_history(clean_limit)}


@router.post("/test-deepseek")
async def test_deepseek() -> dict:
    return await deepseek_client.test_connection()
