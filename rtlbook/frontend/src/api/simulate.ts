import type { SimulateResult } from "../types/simulate";
import type { ParsedWaveform } from "../types/waveform";

const API_BASE = "/api";

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = body?.detail ? `: ${JSON.stringify(body.detail)}` : "";
    throw new Error(`Request failed (${res.status})${detail}`);
  }
  return res.json();
}

export function apiSimulate(rtl: string, testbench: string): Promise<SimulateResult> {
  return fetch(`${API_BASE}/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rtl, testbench }),
  }).then((res) => handle<SimulateResult>(res));
}

export function apiGetSignals(simulationId: string): Promise<ParsedWaveform> {
  return fetch(`${API_BASE}/simulation/${simulationId}/signals`).then((res) =>
    handle<ParsedWaveform>(res)
  );
}
