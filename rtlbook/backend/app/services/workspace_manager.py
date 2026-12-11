"""
Isolated per-run workspaces (Milestone 5).

Every compile (and, from M7, simulate) call gets its own fresh temporary
directory that is guaranteed to be cleaned up afterward - no state or
files leak between requests, and two concurrent requests never share a
directory. This is the "isolated temporary workspace" from the M0
architecture doc; sandboxing (containers) can replace the temp-dir
implementation later without touching CompilationService.
"""
import tempfile
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator, Optional


class WorkspaceManager:
    def __init__(self, base_dir: Optional[Path] = None):
        # base_dir=None uses the OS default temp location. Overridable for
        # tests / environments where the default temp dir isn't writable.
        self.base_dir = base_dir

    @contextmanager
    def create(self) -> Iterator[Path]:
        dir_arg = str(self.base_dir) if self.base_dir else None
        with tempfile.TemporaryDirectory(prefix="rtlbook_", dir=dir_arg) as tmp:
            yield Path(tmp)
