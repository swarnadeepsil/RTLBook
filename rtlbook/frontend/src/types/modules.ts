/** Mirrors backend/app/models/modules.py exactly. */

export interface NotebookCompileErrorEntry {
  file: string;
  line: number | null;
  column: number | null;
  message: string;
  cellId: string | null;
  section: "design" | "testbench" | null;
}

export type CompilationStatus = "success" | "failed";
export type SimulationStatus = "completed" | "failed" | "timeout" | "not_run";

export interface NotebookSimulateResult {
  simulationId: string | null;
  compilationStatus: CompilationStatus;
  simulationStatus: SimulationStatus;
  stdout: string;
  stderr: string;
  waveformAvailable: boolean;
  compileErrors: NotebookCompileErrorEntry[];
  includedCellIds: string[];
}

export interface ModuleBrowserEntry {
  name: string;
  cellIds: string[];
  line: number;
}

export interface ModuleBrowserResult {
  modules: ModuleBrowserEntry[];
  duplicates: ModuleBrowserEntry[];
}

/** Adapts the richer notebook-run error shape (cellId/section-aware)
 * back into the plain {file,line,column,message} shape
 * CompilationOutputPanel already knows how to render (unchanged since
 * M6) - so that component needed no changes for this feature. Errors
 * belonging to the cell actually being run are relabeled to
 * "design.v"/"testbench.v" specifically so the existing click-to-navigate
 * logic in DesignTestbenchCell (which matches on exactly those two
 * filenames) keeps working unchanged. Errors from a *dependency* cell
 * are labeled with that cell's id instead - clicking those currently
 * does nothing (no editor for another cell is open here), which is a
 * known, documented limitation, not a bug: full cross-cell navigation
 * is a natural follow-up, not part of this feature. */
export function adaptNotebookCompileErrors(
  errors: NotebookCompileErrorEntry[],
  targetCellId: string
): { file: string; line: number | null; column: number | null; message: string }[] {
  return errors.map((e) => {
    let file = e.file;
    if (e.cellId === targetCellId) {
      if (e.section === "design") file = "design.v";
      else if (e.section === "testbench") file = "testbench.v";
    } else if (e.cellId) {
      file = `Cell ${e.cellId} (${e.section ?? "design"})`;
    }
    return { file, line: e.line, column: e.column, message: e.message };
  });
}
