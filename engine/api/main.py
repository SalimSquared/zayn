import uvicorn
from fastapi import FastAPI

from engine.api.routes.documents import router as documents_router
from engine.api.routes.health import router as health_router
from engine.api.settings import settings

app = FastAPI(title=settings.APP_NAME)

app.include_router(health_router)
app.include_router(documents_router)

if __name__ == "__main__":
    uvicorn.run(
        "engine.api.main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=False,
    )
