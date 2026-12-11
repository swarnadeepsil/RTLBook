/** Mirrors backend/app/models/auto_test.py exactly. */

export interface AutoTestPortInfo {
  name: string;
  direction: "input" | "output" | "inout";
  width: number;
  signed: boolean;
}

export interface AutoTestVectorResult {
  test: number;
  /** portName -> raw VCD-style bit string ("00101101", "xxxxxxxx") -
   * exactly the same shape as a Transition.value from types/waveform.ts,
   * so signalValueUtils.formatValue works on these unchanged. */
  values: Record<string, string>;
}

export interface AutoTestResult {
  status: "success" | "error";
  errorMessage: string | null;

  moduleName: string | null;
  ports: AutoTestPortInfo[];

  testsRequested: number;
  testsExecuted: number;
  seed: number | null;

  simulationId: string | null;
  waveformAvailable: boolean;
  includedCellIds: string[];

  results: AutoTestVectorResult[];

  stdout: string;
  stderr: string;
}
