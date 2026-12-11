import type { ModuleBrowserResult, NotebookSimulateResult } from "../types/modules";

const API_BASE = "/api";

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = body?.detail ? `: ${JSON.stringify(body.detail)}` : "";
    throw new Error(`Request failed (${res.status})${detail}`);
  }
  return res.json();
}

/** Runs `targetCellId`, automatically resolving and including whatever
 * other cells' Design sections it depends on. `otherModules` is every
 * other RTL cell's Design content, keyed by cell id - candidates the
 * backend's dependency resolver may pull in. Never includes any other
 * cell's testbench content (there's no field for it) - see the
 * "Testbench isolation" section of the README. */
export function apiNotebookSimulate(
  targetCellId: string,
  targetDesign: string,
  testbench: string,
  otherModules: Record<string, string>,
  signal?: AbortSignal
): Promise<NotebookSimulateResult> {
  return fetch(`${API_BASE}/notebook/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetCellId, targetDesign, testbench, otherModules }),
    signal,
  }).then((res) => handle<NotebookSimulateResult>(res));
}

/** modules: every RTL cell's Design content, keyed by cell id. */
export function apiGetModuleBrowser(modules: Record<string, string>): Promise<ModuleBrowserResult> {
  return fetch(`${API_BASE}/notebook/modules`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ modules }),
  }).then((res) => handle<ModuleBrowserResult>(res));
}
