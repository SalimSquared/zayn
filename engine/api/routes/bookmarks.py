"""Bookmark and bookmark-folder CRUD routes.

  GET    /bookmark-folders                   list all folders
  POST   /bookmark-folders                   create a folder
  PATCH  /bookmark-folders/{folder_id}       rename or recolor a folder
  DELETE /bookmark-folders/{folder_id}       delete folder (bookmarks unfiled)

  GET    /bookmarks                          list bookmarks (?document_id=, ?folder_id=)
  POST   /bookmarks                          create a bookmark
  GET    /bookmarks/{bookmark_id}            fetch one bookmark
  PATCH  /bookmarks/{bookmark_id}            update note / folder / color
  DELETE /bookmarks/{bookmark_id}            delete a bookmark

  GET    /bookmarks/segment-check            ?document_id=&segment_id= → existing bookmark or null
"""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from engine.db import repository

router = APIRouter(tags=["bookmarks"])


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------

class CreateFolderRequest(BaseModel):
    name: str
    color: Optional[str] = "#b89155"


class UpdateFolderRequest(BaseModel):
    name: Optional[str] = None
    color: Optional[str] = None


class CreateBookmarkRequest(BaseModel):
    document_id: str
    segment_id: str
    text: str
    block_id: Optional[str] = None
    page_number: Optional[int] = None
    note: Optional[str] = None
    folder_id: Optional[str] = None
    color: Optional[str] = None


class UpdateBookmarkRequest(BaseModel):
    note: Optional[str] = None
    folder_id: Optional[str] = "__keep__"
    color: Optional[str] = None


# ---------------------------------------------------------------------------
# Folder routes
# ---------------------------------------------------------------------------

@router.get("/bookmark-folders")
def list_folders() -> list[dict[str, Any]]:
    return repository.get_bookmark_folders()


@router.post("/bookmark-folders", status_code=201)
def create_folder(req: CreateFolderRequest) -> dict[str, Any]:
    name = (req.name or "").strip()
    if not name:
        raise HTTPException(status_code=422, detail="Folder name cannot be empty.")
    return repository.create_bookmark_folder(name=name, color=req.color or "#b89155")


@router.patch("/bookmark-folders/{folder_id}")
def update_folder(folder_id: str, req: UpdateFolderRequest) -> dict[str, Any]:
    result = repository.update_bookmark_folder(
        folder_id=folder_id,
        name=req.name,
        color=req.color,
    )
    if result is None:
        raise HTTPException(status_code=404, detail="Folder not found.")
    return result


@router.delete("/bookmark-folders/{folder_id}", status_code=204)
def delete_folder(folder_id: str) -> None:
    ok = repository.delete_bookmark_folder(folder_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Folder not found.")


# ---------------------------------------------------------------------------
# Bookmark routes
# ---------------------------------------------------------------------------

@router.get("/bookmarks/segment-check")
def segment_check(
    document_id: str = Query(...),
    segment_id: str = Query(...),
) -> dict[str, Any]:
    """Return existing bookmark for this segment, or {"bookmark": null}."""
    bm = repository.get_document_bookmark_for_segment(document_id, segment_id)
    return {"bookmark": bm}


@router.get("/bookmarks")
def list_bookmarks(
    document_id: Optional[str] = Query(None),
    folder_id: Optional[str] = Query(None),
) -> list[dict[str, Any]]:
    return repository.get_bookmarks(document_id=document_id, folder_id=folder_id)


@router.post("/bookmarks", status_code=201)
def create_bookmark(req: CreateBookmarkRequest) -> dict[str, Any]:
    text = (req.text or "").strip()
    if not text:
        raise HTTPException(status_code=422, detail="Bookmark text cannot be empty.")
    if not req.document_id or not req.segment_id:
        raise HTTPException(
            status_code=422, detail="document_id and segment_id are required.")
    return repository.create_bookmark(
        document_id=req.document_id,
        segment_id=req.segment_id,
        text=text,
        block_id=req.block_id,
        page_number=req.page_number,
        note=req.note,
        folder_id=req.folder_id,
        color=req.color,
    )


@router.get("/bookmarks/{bookmark_id}")
def get_bookmark(bookmark_id: str) -> dict[str, Any]:
    bm = repository.get_bookmark(bookmark_id)
    if bm is None:
        raise HTTPException(status_code=404, detail="Bookmark not found.")
    return bm


@router.patch("/bookmarks/{bookmark_id}")
def update_bookmark(bookmark_id: str, req: UpdateBookmarkRequest) -> dict[str, Any]:
    # folder_id sentinel: "__keep__" means do not change; explicit None clears it.
    if req.folder_id == "__keep__":
        folder_id_arg: Any = ...  # Ellipsis = sentinel in repository.update_bookmark
    else:
        folder_id_arg = req.folder_id  # None or a real folder id

    result = repository.update_bookmark(
        bookmark_id=bookmark_id,
        note=req.note,
        folder_id=folder_id_arg,
        color=req.color,
    )
    if result is None:
        raise HTTPException(status_code=404, detail="Bookmark not found.")
    return result


@router.delete("/bookmarks/{bookmark_id}", status_code=204)
def delete_bookmark(bookmark_id: str) -> None:
    ok = repository.delete_bookmark(bookmark_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Bookmark not found.")
