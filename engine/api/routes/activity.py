"""Activity history API for Zayn's assistant execution ledger."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, HTTPException

from engine.storage import activity_store, obsidian_workspace

router = APIRouter(tags=["activity"])


@router.get("/activity")
def list_activity(
    type: Optional[str] = None,  # noqa: A002 - API query name
    document_id: Optional[str] = None,
    since: Optional[str] = None,
    limit: int = 50,
) -> dict:
    return {
        "status": "ok",
        "events": activity_store.list_activity(
            event_type=type,
            document_id=document_id,
            since=since,
            limit=limit,
        ),
    }


@router.get("/activity/recent")
def recent_activity(limit: int = 30) -> dict:
    return {"status": "ok", "events": activity_store.list_activity(limit=limit)}


@router.get("/activity/{event_id}")
def get_activity(event_id: str) -> dict:
    event = activity_store.get_activity(event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Activity event not found.")
    return {"status": "ok", "event": event}


@router.post("/activity/mirror")
def mirror_activity() -> dict:
    path = obsidian_workspace.mirror_activity(activity_store.list_activity(limit=100))
    if not path:
        raise HTTPException(status_code=400, detail="Obsidian writing is not enabled or no vault is configured.")
    return {"status": "ok", "obsidian_path": path}
