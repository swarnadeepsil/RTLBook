"""
Health check endpoint.

Used by the frontend on load to verify frontend<->backend connectivity
(see src/api/health.ts and App.tsx on the frontend side).
"""
from fastapi import APIRouter

router = APIRouter(tags=["health"])


@router.get("/health")
def get_health() -> dict[str, str]:
    return {"status": "ok"}
