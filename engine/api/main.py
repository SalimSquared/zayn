import logging

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from engine.api.routes.documents import router as documents_router
from engine.api.routes.health import router as health_router
from engine.api.routes.tts import router as tts_router
from engine.api.routes.voice import router as voice_router
from engine.api.routes.voice_wake import router as voice_wake_router
from engine.api.routes.parsers import router as parsers_router
from engine.api.routes.assistant import router as assistant_router
from engine.api.routes.workspace import router as workspace_router
from engine.api.routes.settings import router as settings_router
from engine.api.routes.actions import router as actions_router
from engine.api.routes.briefing import router as briefing_router
from engine.api.routes.activity import router as activity_router
from engine.api.routes.apple import router as apple_router
from engine.api.routes.bookmarks import router as bookmarks_router
from engine.api.routes.knowledge_weaving import router as knowledge_weaving_router
from engine.api.routes.projects import router as projects_router
from engine.api.settings import settings
from engine.tts.voice_profile import ensure_zayn_profile

# Basic logging so engine logs (parsing, TTS generation) are visible.
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

app = FastAPI(title=settings.APP_NAME)

try:
    ensure_zayn_profile()
except Exception:
    logging.getLogger("zayn.tts").exception(
        "Failed to initialize the Zayn voice profile.")

# Allow the local Vite dev frontend (apps/web) to call the API. Scoped to
# localhost dev origins only — local-first, nothing opened to the wider web.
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
app.include_router(voice_wake_router)
app.include_router(parsers_router)
app.include_router(assistant_router)
app.include_router(workspace_router)
app.include_router(settings_router)
app.include_router(actions_router)
app.include_router(briefing_router)
app.include_router(activity_router)
app.include_router(apple_router)
app.include_router(bookmarks_router)
app.include_router(knowledge_weaving_router)
app.include_router(projects_router)

if __name__ == "__main__":
    uvicorn.run(
        "engine.api.main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=False,
    )
