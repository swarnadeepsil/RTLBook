import type { CompileErrorEntry } from "./compile";

/** Mirrors backend/app/models/simulation.py exactly. */
export type CompilationStatus = "success" | "failed";
export type SimulationStatus = "completed" | "failed" | "timeout" | "not_run";

export interface SimulateResult {
  simulationId: string;
  compilationStatus: CompilationStatus;
  simulationStatus: SimulationStatus;
  stdout: string;
  stderr: string;
  waveformAvailable: boolean;
  compileErrors: CompileErrorEntry[];
}
