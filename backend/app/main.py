"""Point d'entrée FastAPI."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from .database import Base, engine
from .routers import auth, reference, simulation, users


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Crée les tables manquantes (dont users et user_roles) sans toucher aux
    # données existantes.
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="Simulateur de salaire",
    version="1.2026.11",
    lifespan=lifespan,
)

app.include_router(auth.router)
app.include_router(simulation.router)
app.include_router(reference.router)
app.include_router(users.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}


# Sert le frontend compilé lorsqu'il est présent (déploiement conteneurisé).
# En développement, le frontend est servi séparément par Vite.
STATIC_DIR = Path(os.getenv("STATIC_DIR", Path(__file__).resolve().parent.parent / "static"))
if STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(STATIC_DIR), html=True), name="frontend")
