from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

from .evaluate import crdt_property_sweep, triage_sweep

ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT / "web"


def create_app() -> FastAPI:
    app = FastAPI(title="Udhavi")
    app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

    @app.get("/api/meta")
    def meta():
        return {"name": "Udhavi"}

    @app.get("/api/crdt/verify")
    def crdt_verify(trials: int = 200):
        return crdt_property_sweep(n_trials=trials)

    @app.get("/api/triage/sweep")
    def triage(n: int = 200):
        return triage_sweep(n=n)

    if WEB_DIR.exists():
        app.mount("/web", StaticFiles(directory=str(WEB_DIR)), name="web")

        @app.get("/")
        def index():
            return RedirectResponse(url="/web/index.html")

    return app


app = create_app()
