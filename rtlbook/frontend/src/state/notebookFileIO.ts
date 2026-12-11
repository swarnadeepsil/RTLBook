import { SCHEMA_VERSION, cellToFile, parseNotebookFile } from "../types/notebookFile";
import type { NotebookFile } from "../types/notebookFile";
import type { NotebookCell } from "../types/notebook";

function slugify(name: string): string {
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  return slug || "untitled-notebook";
}

/** Builds a downloadable .rtlbook file from the current notebook state and
 * triggers a browser download. Uses whatever id/timestamps are already
 * known (falling back to placeholders for a never-saved notebook) - export
 * doesn't require the notebook to have been saved to the backend first. */
export function downloadNotebook(
  name: string,
  cells: NotebookCell[],
  notebookId: string | null,
  createdAt: string | null
): void {
  const now = new Date().toISOString();
  const file: NotebookFile = {
    version: SCHEMA_VERSION,
    metadata: {
      id: notebookId ?? "unsaved",
      name,
      createdAt: createdAt ?? now,
      updatedAt: now,
    },
    cells: cells.map(cellToFile),
  };

  const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${slugify(name)}.rtlbook`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Reads an uploaded File as text and parses/validates it as a .rtlbook
 * notebook. Throws NotebookFileError (from notebookFile.ts) on anything
 * malformed, with a message meant to be shown to the user directly. */
export async function readNotebookFile(file: File): Promise<NotebookFile> {
  const text = await file.text();
  return parseNotebookFile(text);
}
