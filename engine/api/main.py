import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from engine.api.routes.documents import router as documents_router
from engine.api.routes.health import router as health_router
from engine.api.settings import settings

app = FastAPI(title=settings.APP_NAME)

# Allow the local Vite dev frontend (apps/web) to call the API. Scoped to
# localhost dev origins only — local-first, nothing opened to the wider web.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router)
app.include_router(documents_router)

if __name__ == "__main__":
    uvicorn.run(
        "engine.api.main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=False,
    )
