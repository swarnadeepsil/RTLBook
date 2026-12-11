import type { CompileResult } from "../../types/compile";
import type { SimulationStatus } from "../../types/simulate";
import type { ExecutionStatus } from "../../types/notebook";

interface CompilationOutputPanelProps {
  status: ExecutionStatus;
  result?: CompileResult;
  /** M7-M9: shown as a second status line once compilation succeeded -
   * compiling and simulating are distinct steps with distinct failure
   * modes (see backend SimulateResponse). */
  simulationStatus?: SimulationStatus;
  /** Called when the user clicks an error row with a known file+line, so
   * the caller can jump the matching editor to that line. Basic line
   * navigation for M6 - no persistent highlight/decoration yet. */
  onNavigateToError: (file: string, line: number) => void;
}

const SIMULATION_STATUS_TEXT: Record<SimulationStatus, { label: string; className: string }> = {
  completed: { label: "✓ Simulation completed", className: "text-green-700" },
  failed: { label: "✗ Simulation failed", className: "text-red-700" },
  timeout: { label: "✗ Simulation timed out", className: "text-red-700" },
  not_run: { label: "", className: "" }, // compilation failed - nothing to show
};

/**
 * Shown below the Design/Testbench editor pair. Deliberately shows both
 * the raw compiler output AND the parsed error list: the parser only
 * extracts `file:line: message` lines (see backend's
 * CompilationService._parse_errors), so summary text like "N error(s)
 * during elaboration." or "I give up." would otherwise be lost.
 */
export function CompilationOutputPanel({
  status,
  result,
  simulationStatus,
  onNavigateToError,
}: CompilationOutputPanelProps) {
  if (status === "idle") return null;

  if (status === "running") {
    return (
      <div className="border-t border-gray-100 px-3 py-2">
        <p className="text-sm text-gray-400">Compiling &amp; simulating…</p>
      </div>
    );
  }

  const rawOutput = [result?.stdout, result?.stderr].filter(Boolean).join("\n");
  const simStatusInfo = simulationStatus ? SIMULATION_STATUS_TEXT[simulationStatus] : null;

  return (
    <div className="border-t border-gray-100 px-3 py-2">
      <div className="mb-2 flex flex-col gap-0.5">
        {result?.success ? (
          <span className="text-sm font-medium text-green-700">✓ Compilation successful</span>
        ) : (
          <span className="text-sm font-medium text-red-700">✗ Compilation failed</span>
        )}
        {simStatusInfo?.label && (
          <span className={`text-sm font-medium ${simStatusInfo.className}`}>{simStatusInfo.label}</span>
        )}
      </div>

      {result && result.errors.length > 0 && (
        <div className="mb-2 space-y-1">
          {result.errors.map((err, i) => (
            <button
              key={i}
              onClick={() => err.line !== null && onNavigateToError(err.file, err.line)}
              disabled={err.line === null}
              className="block w-full rounded border border-red-100 bg-red-50 px-2 py-1.5 text-left text-xs text-red-800 hover:bg-red-100 disabled:cursor-default disabled:hover:bg-red-50"
              title={err.line !== null ? "Jump to this line" : undefined}
            >
              <span className="font-mono font-medium">
                {err.file}
                {err.line !== null ? `:${err.line}` : ""}
                {err.column !== null ? `:${err.column}` : ""}
              </span>
              <span className="ml-2">{err.message}</span>
            </button>
          ))}
        </div>
      )}

      {rawOutput && (
        <details className="text-xs text-gray-500" open={status === "error" && result?.errors.length === 0}>
          <summary className="cursor-pointer select-none text-gray-400 hover:text-gray-600">
            Compiler / simulation output
          </summary>
          <pre className="mt-1 max-h-40 overflow-auto rounded bg-gray-900 p-2 font-mono text-[11px] text-gray-100">
            {rawOutput}
          </pre>
        </details>
      )}

      {!rawOutput && result?.errors.length === 0 && status === "success" && (
        <p className="text-xs text-gray-400">No compiler output.</p>
      )}
    </div>
  );
}
