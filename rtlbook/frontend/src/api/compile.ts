import type { CompileResult } from "../types/compile";

const API_BASE = "/api";

/** Currently unused by the UI: since M9, Run calls apiSimulate (which
 * compiles as its first step) instead of this directly. Left in place
 * rather than deleted - /api/compile is still a live, tested backend
 * endpoint, and a future "quick syntax check without running a
 * simulation" affordance would call this exact function. */
export async function apiCompile(rtl: string, testbench: string): Promise<CompileResult> {
  const res = await fetch(`${API_BASE}/compile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rtl, testbench }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = body?.detail ? `: ${JSON.stringify(body.detail)}` : "";
    throw new Error(`Compile request failed (${res.status})${detail}`);
  }
  return res.json();
}
