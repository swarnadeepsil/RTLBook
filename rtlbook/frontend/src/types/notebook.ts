/**
 * Notebook cell data model.
 *
 * Kept flat and simple, matching the .rtlbook schema from the M1
 * architecture doc: cells are a flat array, and an RTL cell + its
 * paired testbench cell are linked via `metadata.linkedCellId` rather
 * than a special composite cell type. This keeps the schema easy to
 * extend later (assertion cells, Python analysis cells, etc. just add
 * new `type` values) and keeps notebook JSON serialization simple.
 *
 * The UI (see components/cells/) renders a linked RTL+testbench pair
 * as a single merged card, but the underlying data is still two
 * independent cell records.
 */

import type { CompileResult } from "./compile";
import type { ParsedWaveform } from "./waveform";
import type { SimulationStatus } from "./simulate";
import type { AutoTestResult } from "./autoTest";

export type CellType = "markdown" | "rtl" | "testbench";

export type CodeLanguage = "verilog" | "systemverilog";

/**
 * "error" here means "compiled and RTLBook itself is working fine, but
 * the compile/simulation genuinely failed" (bad Verilog, backend
 * unreachable, etc.) - see CompileResult in types/compile.ts for the
 * real compiler result attached to a cell once it's run.
 */
export type ExecutionStatus = "idle" | "running" | "success" | "error";

export interface CellMetadata {
  /** id of the paired rtl/testbench cell, if this cell is part of a pair */
  linkedCellId?: string | null;
}

interface BaseCell {
  id: string;
  metadata: CellMetadata;
  status: ExecutionStatus;
  /** short human-readable result of the last run, if any (markdown only) */
  output?: string;
  /** real /api/simulate response for the last run, if any (rtl cell only -
   * see DesignTestbenchCell, which stores pair-level results on the rtl
   * cell the same way status/output were stored pre-M6). Named
   * compileResult still (not renamed to simulateResult) since M6's
   * CompilationOutputPanel consumes exactly this shape - see runCell in
   * notebookStore.ts for how a SimulateResult gets adapted into one. */
  compileResult?: CompileResult;
  /** M7-M9: the rest of the /api/simulate response beyond the
   * compile-shaped part above. */
  simulationId?: string;
  simulationStatus?: SimulationStatus;
  waveformAvailable?: boolean;
  /** Parsed signals for this run, once fetched from
   * GET /api/simulation/{id}/signals (only when waveformAvailable). */
  waveform?: ParsedWaveform;
  /** Set if fetching/parsing signals itself failed (separate from a
   * simulation failure - the simulation could succeed but this network
   * call could still fail). */
  waveformError?: string;
  /** Currently selected time in this cell's Signal Values panel (M9).
   * Kept per-cell, not global, since each RTL+testbench pair has its own
   * independent simulation/timeline. Intended to double as the "cursor"
   * a future M10 waveform viewer reads/writes for the same cell. */
  selectedTime?: number | null;

  /** Auto Random Testing feature: "manual" (default - uses the
   * testbench editor, unchanged M2-M10 behavior) or "auto" (generates a
   * temporary testbench instead). The testbench editor stays visible
   * and usable in both modes - this only changes what Run does. */
  runMode?: "manual" | "auto";
  autoTestStatus?: ExecutionStatus;
  autoTestResult?: AutoTestResult;
}

export interface MarkdownCell extends BaseCell {
  type: "markdown";
  content: string;
  /** "edit" shows the textarea, "preview" shows rendered markdown */
  mode: "edit" | "preview";
}

interface CodeCellBase extends BaseCell {
  language: CodeLanguage;
  content: string;
}

/** RTL/design source cell. */
export interface RTLCell extends CodeCellBase {
  type: "rtl";
}

/** Testbench source cell. */
export interface TestbenchCell extends CodeCellBase {
  type: "testbench";
}

/** Either kind of code cell — RTL or testbench. Prefer the specific
 * RTLCell/TestbenchCell types where the distinction matters; use CodeCell
 * for logic that treats both uniformly (e.g. the shared editor component). */
export type CodeCell = RTLCell | TestbenchCell;

export type NotebookCell = MarkdownCell | RTLCell | TestbenchCell;

export function isCodeCell(cell: NotebookCell): cell is CodeCell {
  return cell.type === "rtl" || cell.type === "testbench";
}
