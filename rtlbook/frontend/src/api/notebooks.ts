import type { NotebookCellFile, NotebookFile, NotebookSummary } from "../types/notebookFile";

const API_BASE = "/api";

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = body?.detail ? `: ${JSON.stringify(body.detail)}` : "";
    throw new Error(`Request failed (${res.status})${detail}`);
  }
  return res.json();
}

export function apiCreateNotebook(name: string, cells: NotebookCellFile[]): Promise<NotebookFile> {
  return fetch(`${API_BASE}/notebooks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, cells }),
  }).then((res) => handle<NotebookFile>(res));
}

export function apiListNotebooks(): Promise<NotebookSummary[]> {
  return fetch(`${API_BASE}/notebooks`).then((res) => handle<NotebookSummary[]>(res));
}

export function apiGetNotebook(id: string): Promise<NotebookFile> {
  return fetch(`${API_BASE}/notebooks/${id}`).then((res) => handle<NotebookFile>(res));
}

export function apiSaveNotebook(
  id: string,
  name: string,
  cells: NotebookCellFile[]
): Promise<NotebookFile> {
  return fetch(`${API_BASE}/notebooks/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, cells }),
  }).then((res) => handle<NotebookFile>(res));
}
