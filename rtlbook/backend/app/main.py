"""
RTLBook FastAPI application entrypoint.

M1 scope: app wiring, CORS, and the health endpoint only.
Notebook/compile/simulate routers are scaffolded as placeholders and
will be filled in during their respective milestones (M4, M5, M7).
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import health, notebooks
from app.routers import compile as compile_router
from app.routers import simulate as simulate_router
from app.routers import simulation as simulation_router
from app.routers import notebook_run as notebook_run_router
from app.routers import auto_test as auto_test_router

app = FastAPI(title=settings.app_name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix=settings.api_prefix)
app.include_router(notebooks.router, prefix=settings.api_prefix)
app.include_router(compile_router.router, prefix=settings.api_prefix)
app.include_router(simulate_router.router, prefix=settings.api_prefix)
app.include_router(simulation_router.router, prefix=settings.api_prefix)
app.include_router(notebook_run_router.router, prefix=settings.api_prefix)
app.include_router(auto_test_router.router, prefix=settings.api_prefix)
