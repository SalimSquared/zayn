"""Local macOS Apple Calendar and Reminders routes."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from engine.integrations.apple import calendar as apple_calendar
from engine.integrations.apple import reminders as apple_reminders
from engine.integrations.apple.schemas import AppleIntegrationError, is_macos
from engine.storage import activity_store

router = APIRouter(prefix="/integrations/apple", tags=["apple-integrations"])


class AppleReminderCreateRequest(BaseModel):
    title: str
    notes: str = ""
    due_date: Optional[str] = None
    list_name: Optional[str] = None


class AppleEventCreateRequest(BaseModel):
    title: str
    start_datetime: str
    end_datetime: str
    calendar_name: Optional[str] = None
    location: str = ""
    notes: str = ""


@router.get("/status")
def apple_status() -> dict:
    return {
        "platform": "darwin" if is_macos() else "other",
        "calendar": apple_calendar.status(),
        "reminders": apple_reminders.status(),
    }


@router.get("/calendar/events")
def calendar_events(start: str, end: str) -> dict:
    try:
        return {"status": "ok", "events": apple_calendar.list_events(start=start, end=end)}
    except AppleIntegrationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/reminders")
def reminders(open_only: bool = True, due_today: bool = False, list_name: Optional[str] = None) -> dict:
    try:
        return {
            "status": "ok",
            "reminders": apple_reminders.list_reminders(
                open_only=open_only,
                due_today=due_today,
                list_name=list_name,
            ),
        }
    except AppleIntegrationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/reminders")
def create_reminder(payload: AppleReminderCreateRequest) -> dict:
    try:
        reminder = apple_reminders.create_reminder(**payload.model_dump())
    except AppleIntegrationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    activity_store.record_activity(
        event_type="reminder_created",
        title=f"Apple Reminder created: {reminder.get('title')}",
        metadata={"list_name": reminder.get("list_name"), "due_date": reminder.get("due_date")},
        status="completed",
    )
    return {"status": "ok", "reminder": reminder}


@router.post("/calendar/events")
def create_event(payload: AppleEventCreateRequest) -> dict:
    try:
        event = apple_calendar.create_event(**payload.model_dump())
    except AppleIntegrationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    activity_store.record_activity(
        event_type="calendar_event_created",
        title=f"Calendar event created: {event.get('title')}",
        metadata={"start_datetime": event.get("start_datetime"), "end_datetime": event.get("end_datetime")},
        status="completed",
    )
    return {"status": "ok", "event": event}
