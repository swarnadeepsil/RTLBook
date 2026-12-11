/**
 * Mirrors backend/app/models/compile.py exactly (same field names/shape) -
 * this is the real response from /api/compile, not a mock.
 */
export interface CompileErrorEntry {
  file: string;
  line: number | null;
  /** Icarus Verilog never reports a column - always null today. Kept in
   * the shape (rather than dropped) since the backend contract includes
   * it and a future simulator may populate it. */
  column: number | null;
  message: string;
}

export interface CompileResult {
  success: boolean;
  stdout: string;
  stderr: string;
  errors: CompileErrorEntry[];
}
