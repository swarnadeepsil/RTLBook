"""
Validation for client-supplied cell ids (Phase-5 audit finding).

Cell ids reach the filesystem directly - CompilationService.compile_multi_in
builds filenames as f"cell_{cell_id}.v" for the notebook-wide module reuse
and Auto Random Testing features. Cell ids are supposed to always be
frontend-generated (alphanumeric, e.g. "rtl_ab12cd3" - see
notebookStore.ts's makeId()), but the API accepts them as plain strings
in the request body with no structural guarantee attached, so an API
client - not just the bundled frontend - could send anything.

Verified during audit: a crafted id containing ".." currently causes an
unhandled 500 (the "cell_" prefix happens to corrupt the first path
segment into a directory that doesn't exist, so the write fails) rather
than a clean validation error, and relying on that as a security boundary
is an accident, not a design. This module makes the boundary explicit.
"""
import re

_VALID_CELL_ID_RE = re.compile(r"^[A-Za-z0-9_-]+$")


def is_valid_cell_id(cell_id: str) -> bool:
    return bool(cell_id) and bool(_VALID_CELL_ID_RE.match(cell_id))
