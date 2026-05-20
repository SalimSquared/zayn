"""Morning briefing and local assistant search routes."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from engine.assistant.briefing import build_today_briefing
from engine.assistant.obsidian_search import search_vault
from engine.storage import obsidian_workspace

router = APIRouter(tags=["briefing"])


@router.get("/briefing/today")
def get_today_briefing() -> dict:
    return build_today_briefing()


@router.post("/briefing/today/save")
def save_today_briefing() -> dict:
    briefing = build_today_briefing()
    out_path = obsidian_workspace.mirror_briefing(briefing)
    if not out_path:
        raise HTTPException(status_code=400, detail="Obsidian writing is not enabled or no vault is configured.")
    return {"status": "ok", "briefing": briefing, "obsidian_path": out_path}


@router.get("/obsidian/search")
def search_obsidian(q: str, limit: int = 10) -> dict:
    if not q.strip():
        raise HTTPException(status_code=400, detail="Search query is required.")
    result = search_vault(q, limit=limit)
    if result.get("status") == "error":
        raise HTTPException(status_code=400, detail=result.get("message", "Obsidian search failed."))
    return result
