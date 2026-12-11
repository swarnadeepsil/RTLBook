"""
Central configuration for RTLBook backend.

Kept intentionally small for M1 — only what health/CORS setup needs.
Later milestones (compile/simulate) will extend this with simulator
paths, workspace root, and execution timeouts rather than hardcoding
them in services.
"""
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="RTLBOOK_")

    app_name: str = "RTLBook Backend"
    api_prefix: str = "/api"

    # Origins allowed to call the API during local development.
    # The Vite dev server defaults to 5173.
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    # Where .rtlbook files are persisted. Local filesystem for the MVP;
    # see NotebookManager for the note on swapping this out later.
    notebooks_dir: Path = Path(__file__).resolve().parent.parent / "data" / "notebooks"

    # Icarus Verilog. Configurable so a system without it on PATH (or with
    # multiple versions) can point at a specific binary via
    # RTLBOOK_IVERILOG_PATH.
    iverilog_path: str = "iverilog"
    compile_timeout_seconds: int = 600

    # vvp (Icarus Verilog's simulation runtime) and where simulation
    # workspaces (compiled binary, waveform.vcd, logs) are kept. Unlike
    # compile's fully ephemeral temp dir, these are NOT auto-deleted -
    # a future milestone's GET /api/simulation/{id}/* endpoints need the
    # waveform/logs to still be there after this request returns.
    vvp_path: str = "vvp"
    simulate_timeout_seconds: int = 600
    simulations_dir: Path = Path(__file__).resolve().parent.parent / "data" / "simulations"

    # Auto Random Testing (feature): upper bound on how many test
    # vectors a single request can ask for, regardless of what the
    # client sends - "arbitrary positive integer values within a safe
    # configurable limit".
    auto_test_max_count: int = 1000


settings = Settings()
