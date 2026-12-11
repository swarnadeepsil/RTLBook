"""
Notebook-wide module index and dependency resolution (notebook-wide
module reuse feature).

Builds a name -> defining-cell(s) index across every RTL cell's Design
source, then resolves which cells' Design a given target cell needs
compiled alongside it, by walking its instantiations transitively.

Duplicate-name checking here is scoped to what a specific run actually
needs, not the whole notebook: if Cell 5 happens to redefine a module
name that Cell 1 never uses, running Cell 1 shouldn't fail over it - see
build_module_browser() for the separate, always-on notebook-wide
duplicate listing used by the UI's module browser panel, which is where
"any duplicate anywhere" is meant to surface.
"""
from dataclasses import dataclass
from typing import Dict, List, Set

from app.services.module_discovery import discover_definitions, discover_instantiations


class DuplicateModuleError(Exception):
    def __init__(self, name: str, cell_ids: List[str]):
        self.name = name
        self.cell_ids = cell_ids
        super().__init__(
            f"Duplicate module definition '{name}' found in cells: {', '.join(cell_ids)}"
        )


class MissingModuleError(Exception):
    def __init__(self, name: str, used_by_cell_id: str, line: int):
        self.name = name
        self.used_by_cell_id = used_by_cell_id
        self.line = line
        super().__init__(
            f"Module '{name}' instantiated in cell {used_by_cell_id} (line {line}) "
            f"is not defined anywhere in this notebook"
        )


@dataclass
class ModuleDefinitionEntry:
    name: str
    cell_id: str
    line: int


def build_definition_index(sources: Dict[str, str]) -> Dict[str, List[ModuleDefinitionEntry]]:
    """sources: cellId -> Design content. Returns module name -> every
    cell that defines it (usually one entry; more than one means a
    notebook-wide naming collision)."""
    index: Dict[str, List[ModuleDefinitionEntry]] = {}
    for cell_id, content in sources.items():
        for occurrence in discover_definitions(content):
            index.setdefault(occurrence.name, []).append(
                ModuleDefinitionEntry(name=occurrence.name, cell_id=cell_id, line=occurrence.line)
            )
    return index


def resolve_dependencies(target_cell_id: str, sources: Dict[str, str]) -> Set[str]:
    """Returns the set of cell ids (including target_cell_id) whose
    Design sections must be compiled together for target_cell_id to run,
    by transitively following its instantiations.

    Raises MissingModuleError if an instantiated module isn't defined
    anywhere in `sources`, or DuplicateModuleError if it's defined in
    more than one cell (ambiguous - "do not silently choose one").
    """
    if target_cell_id not in sources:
        raise KeyError(f"target_cell_id '{target_cell_id}' not present in sources")

    index = build_definition_index(sources)

    included: Set[str] = {target_cell_id}
    to_visit: List[str] = [target_cell_id]
    visited: Set[str] = set()

    while to_visit:
        current = to_visit.pop()
        if current in visited:
            continue
        visited.add(current)

        for occurrence in discover_instantiations(sources[current]):
            entries = index.get(occurrence.name)
            if not entries:
                raise MissingModuleError(occurrence.name, current, occurrence.line)

            unique_cells = sorted({e.cell_id for e in entries})
            if len(unique_cells) > 1:
                raise DuplicateModuleError(occurrence.name, unique_cells)

            resolved_cell_id = unique_cells[0]
            if resolved_cell_id == current or resolved_cell_id in included:
                continue
            included.add(resolved_cell_id)
            to_visit.append(resolved_cell_id)

    return included


@dataclass
class ModuleBrowserEntry:
    name: str
    cell_ids: List[str]
    line: int  # first-seen occurrence's line, for a UI convenience link


def build_module_browser(sources: Dict[str, str]) -> List[ModuleBrowserEntry]:
    """All module names defined anywhere in the notebook, each cell that
    defines it, always computed - not scoped to any particular run. This
    is what powers the UI's "Modules in Notebook" panel and surfaces
    notebook-wide duplicates even if nothing currently in use actually
    triggers one (see module docstring)."""
    index = build_definition_index(sources)
    entries = [
        ModuleBrowserEntry(
            name=name,
            cell_ids=sorted({e.cell_id for e in defs}),
            line=defs[0].line,
        )
        for name, defs in index.items()
    ]
    entries.sort(key=lambda e: e.name)
    return entries
