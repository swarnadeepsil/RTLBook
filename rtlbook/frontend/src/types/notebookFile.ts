import type { CellMetadata, CellType, CodeLanguage } from "./notebook";

/**
 * .rtlbook file format types (Milestone 4).
 *
 * These mirror backend/app/models/{cell,notebook}.py field-for-field
 * (including the camelCase field names, chosen for exactly this reason -
 * one casing convention shared by the file format on both ends). Kept
 * separate from the runtime NotebookCell types in notebook.ts on purpose:
 * the file format has no `status`/`output`/`mode` fields, since those are
 * either transient UI state or simulation-artifact-shaped data that must
 * not be embedded in notebook JSON (see the M0 architecture doc).
 */

export const SCHEMA_VERSION = "1.0";

export interface ExecutionStateFile {
  status: "idle";
}

interface BaseCellFile {
  id: string;
  metadata: CellMetadata;
  executionState: ExecutionStateFile;
}

export interface MarkdownCellFile extends BaseCellFile {
  type: "markdown";
  content: string;
}

export interface CodeCellFile extends BaseCellFile {
  type: "rtl" | "testbench";
  language: CodeLanguage;
  content: string;
}

export type NotebookCellFile = MarkdownCellFile | CodeCellFile;

export interface NotebookMetadataFile {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotebookFile {
  version: string;
  metadata: NotebookMetadataFile;
  cells: NotebookCellFile[];
}

export interface NotebookSummary {
  id: string;
  name: string;
  updatedAt: string;
}

/** Thrown by parseNotebookFile on malformed/unsupported input, with a
 * message written to be shown directly to the user (Import dialog). */
export class NotebookFileError extends Error {}

/** Minimal client-side shape check for an imported file. The backend's
 * Pydantic models are the real source of truth for validation (reciprocal
 * cell links, discriminated cell types, etc.) - this just gives a fast,
 * friendly error before we bother sending anything over the network. */
export function parseNotebookFile(raw: string): NotebookFile {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new NotebookFileError("This file isn't valid JSON.");
  }
  if (typeof data !== "object" || data === null) {
    throw new NotebookFileError("This file doesn't look like a .rtlbook notebook.");
  }
  const obj = data as Record<string, unknown>;
  if (obj.version !== SCHEMA_VERSION) {
    throw new NotebookFileError(
      `Unsupported .rtlbook version "${String(obj.version)}" (expected "${SCHEMA_VERSION}").`
    );
  }
  if (!Array.isArray(obj.cells)) {
    throw new NotebookFileError("This file's \"cells\" field is missing or not a list.");
  }
  if (typeof obj.metadata !== "object" || obj.metadata === null) {
    throw new NotebookFileError("This file is missing notebook metadata.");
  }
  const validTypes: CellType[] = ["markdown", "rtl", "testbench"];
  for (const cell of obj.cells as Record<string, unknown>[]) {
    if (!validTypes.includes(cell.type as CellType)) {
      throw new NotebookFileError(`Unknown cell type "${String(cell.type)}" in this file.`);
    }
  }
  return data as NotebookFile;
}

// --- Conversion between runtime cells (notebook.ts) and file cells ---
// Kept in this file so both directions of the mapping live next to the
// schema they map to/from.

import type { MarkdownCell, NotebookCell, RTLCell, TestbenchCell } from "./notebook";

export function cellToFile(cell: NotebookCell): NotebookCellFile {
  const executionState: ExecutionStateFile = { status: "idle" };
  if (cell.type === "markdown") {
    return { id: cell.id, type: "markdown", content: cell.content, metadata: cell.metadata, executionState };
  }
  return {
    id: cell.id,
    type: cell.type,
    language: cell.language,
    content: cell.content,
    metadata: cell.metadata,
    executionState,
  };
}

/** Converts a file cell back into a runtime cell. Runtime-only fields
 * (status, output, markdown mode) are reset to their defaults - there is
 * no meaningful saved run state to restore yet (see ExecutionStateFile). */
export function cellFromFile(cell: NotebookCellFile): NotebookCell {
  if (cell.type === "markdown") {
    const md: MarkdownCell = {
      id: cell.id,
      type: "markdown",
      content: cell.content,
      metadata: cell.metadata,
      status: "idle",
      mode: "edit",
    };
    return md;
  }
  if (cell.type === "rtl") {
    const rtl: RTLCell = {
      id: cell.id,
      type: "rtl",
      language: cell.language,
      content: cell.content,
      metadata: cell.metadata,
      status: "idle",
    };
    return rtl;
  }
  const tb: TestbenchCell = {
    id: cell.id,
    type: "testbench",
    language: cell.language,
    content: cell.content,
    metadata: cell.metadata,
    status: "idle",
  };
  return tb;
}
