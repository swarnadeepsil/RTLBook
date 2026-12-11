import type { AutoTestResult } from "../types/autoTest";

const API_BASE = "/api";

export function apiRunAutoTest(
  targetCellId: string,
  design: string,
  testCount: number,
  seed: number | null,
  otherModules: Record<string, string>,
  signal?: AbortSignal
): Promise<AutoTestResult> {
  return fetch(`${API_BASE}/notebook/auto-test`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      targetCellId,
      design,
      testCount,
      seed,
      otherModules,
    }),
    signal,
  }).then(async (res) => {
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      const detail = body?.detail ? `: ${JSON.stringify(body.detail)}` : "";
      throw new Error(`Request failed (${res.status})${detail}`);
    }
    return res.json();
  });
}
