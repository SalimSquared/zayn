"""Sidecar entry point for PyInstaller packaging."""

import logging
import sys
import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from engine.api.routes.documents import router as documents_router
from engine.api.routes.health import router as health_router
from engine.api.routes.tts import router as tts_router
from engine.api.routes.voice import router as voice_router
from engine.api.routes.parsers import router as parsers_router
from engine.api.routes.assistant import router as assistant_router
from engine.api.routes.workspace import router as workspace_router
from engine.api.routes.settings import router as settings_router
from engine.api.routes.actions import router as actions_router
from engine.api.routes.briefing import router as briefing_router
from engine.api.routes.activity import router as activity_router
from engine.api.routes.apple import router as apple_router
from engine.api.settings import settings
from engine.db.schema import init_db
from engine.tts.voice_profile import ensure_zayn_profile

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

def create_app() -> FastAPI:
    init_db()
    try:
        ensure_zayn_profile()
    except Exception:
        logging.getLogger("zayn.tts").exception(
            "Failed to initialize the Zayn voice profile.")
    
    app = FastAPI(title=settings.APP_NAME)

    # In production, Tauri runs from tauri://localhost or similar depending on the OS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "tauri://localhost",
            "https://tauri.localhost",
            "http://tauri.localhost",
        ],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health_router)
    app.include_router(documents_router)
    app.include_router(tts_router)
    app.include_router(voice_router)
    app.include_router(parsers_router)
    app.include_router(assistant_router)
    app.include_router(workspace_router)
    app.include_router(settings_router)
    app.include_router(actions_router)
    app.include_router(briefing_router)
    app.include_router(activity_router)
    app.include_router(apple_router)

    return app

app = create_app()

def main():
    print("Starting Zayn FastAPI sidecar...", file=sys.stderr)
    uvicorn.run(
        "engine.api.sidecar_main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=False,
        log_level="info",
    )

if __name__ == "__main__":
    main()
