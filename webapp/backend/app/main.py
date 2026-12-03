"""FastAPI application entrypoint for the Day 01 dashboard."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes import router
from app.core import config
from app.services import demo


@asynccontextmanager
async def lifespan(app: FastAPI):
    config.ensure_dirs()
    # Safety: if a previous demo left the seed broken, restore it on startup.
    demo.restore_on_startup()
    yield


app = FastAPI(
    title="Day 01 ELT Dashboard API",
    description="Interactive dashboard for the dbt + DuckDB ELT project.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)

# Serve the built React app from the same origin when available (production).
if (config.FRONTEND_DIST / "index.html").exists():
    app.mount(
        "/",
        StaticFiles(directory=str(config.FRONTEND_DIST), html=True),
        name="frontend",
    )
else:

    @app.get("/")
    def root() -> JSONResponse:
        return JSONResponse(
            {
                "service": "Day 01 ELT Dashboard API",
                "status": "ok",
                "note": "Frontend not built yet. Run `npm run dev` or `npm run build`.",
                "api": "/api/health",
                "docs": "/docs",
            }
        )


if __name__ == "__main__":  # pragma: no cover
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
