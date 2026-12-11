import { useRef } from "react";
import type { RTLCell, TestbenchCell } from "../../types/notebook";
import { useNotebookStore } from "../../state/notebookStore";
import { StatusBadge } from "./StatusBadge";
import { CellControls } from "./CellControls";
import { CodeEditor, type CodeEditorHandle } from "../editor/CodeEditor";
import { CompilationOutputPanel } from "../output/CompilationOutputPanel";
import { SignalValuesPanel } from "../output/SignalValuesPanel";
import { AutoTestPanel } from "../output/AutoTestPanel";
import { WaveformViewer } from "../waveform/WaveformViewer";

interface DesignTestbenchCellProps {
  rtl: RTLCell;
  testbench: TestbenchCell;
  canMoveUp: boolean;
  canMoveDown: boolean;
}

const STATUS_LABEL: Record<string, string> = {
  running: "Simulating…",
  success: "Simulated",
  error: "Failed",
};

/**
 * Renders a linked RTL + testbench pair as a single merged card, per the
 * target layout in the project spec: one shared header (type indicator,
 * run/delete/move, status) above a two-column editor area, with a shared
 * output panel below - matching how these two sources are actually
 * compiled and simulated together.
 *
 * Auto Random Testing feature: a Run Mode toggle switches which results
 * panel is shown (manual CompilationOutputPanel vs. AutoTestPanel) - it
 * does NOT hide the Testbench editor (still fully visible/editable in
 * both modes) and does NOT change what the header's Run button does
 * (always runs the manual testbench, unchanged since M6/M9). Auto mode
 * has its own dedicated "Generate & Run" trigger inside AutoTestPanel,
 * matching the feature's own UI mockup showing it as a distinct action.
 *
 * Milestone 11: Stop/Clear wired here for both modes, and the header's
 * "running" state reflects whichever mode is currently active.
 */
export function DesignTestbenchCell({ rtl, testbench, canMoveUp, canMoveDown }: DesignTestbenchCellProps) {
  const {
    updateContent,
    deleteCell,
    moveCell,
    runCell,
    runAutoTest,
    setRunMode,
    setSelectedTime,
    cancelRun,
    clearOutput,
  } = useNotebookStore();
  const rtlEditorRef = useRef<CodeEditorHandle>(null);
  const testbenchEditorRef = useRef<CodeEditorHandle>(null);

  const mode = rtl.runMode ?? "manual";
  const running = mode === "manual" ? rtl.status === "running" : rtl.autoTestStatus === "running";

  function handleNavigateToError(file: string, line: number) {
    // Icarus reports the exact filenames we write to the workspace
    // (see CompilationService) - "design.v" is always the RTL cell's
    // content, "testbench.v" always the testbench cell's.
    if (file === "design.v") rtlEditorRef.current?.revealLine(line);
    else if (file === "testbench.v") testbenchEditorRef.current?.revealLine(line);
  }

  const compiledOk = rtl.compileResult?.success;
  const showManualWaveform = mode === "manual" && compiledOk && rtl.waveform;
  const showAutoWaveform = mode === "auto" && rtl.autoTestResult?.status === "success" && rtl.waveform;

  return (
    <div className="rounded-lg border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-3 py-2 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <span className="rounded bg-indigo-100 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
            RTL + Testbench
          </span>
          <StatusBadge status={mode === "manual" ? rtl.status : rtl.autoTestStatus ?? "idle"} label={STATUS_LABEL[mode === "manual" ? rtl.status : rtl.autoTestStatus ?? "idle"]} />
          <div className="inline-flex rounded border border-gray-200 text-[11px] dark:border-gray-600">
            <button
              onClick={() => setRunMode(rtl.id, "manual")}
              title="Run using the testbench you write on the right"
              className={`px-2 py-1 font-medium ${
                mode === "manual"
                  ? "bg-gray-800 text-white"
                  : "bg-white text-gray-600 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
              }`}
            >
              Manual Testbench
            </button>
            <button
              onClick={() => setRunMode(rtl.id, "auto")}
              title="Generate a temporary testbench and run random tests automatically"
              className={`border-l border-gray-200 px-2 py-1 font-medium dark:border-gray-600 ${
                mode === "auto"
                  ? "bg-purple-700 text-white"
                  : "bg-white text-gray-600 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
              }`}
            >
              Auto Random Test
            </button>
          </div>
        </div>
        <CellControls
          onRun={() => runCell(rtl.id)}
          onDelete={() => deleteCell(rtl.id)}
          onMoveUp={() => moveCell(rtl.id, "up")}
          onMoveDown={() => moveCell(rtl.id, "down")}
          onStop={() => cancelRun(rtl.id)}
          onClear={() => clearOutput(rtl.id)}
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          running={running}
          runLabel="Run"
        />
      </div>

      <div className="grid grid-cols-1 gap-px bg-gray-100 dark:bg-gray-700 md:grid-cols-2">
        <div className="bg-white dark:bg-gray-800">
          <div className="border-b border-gray-100 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-700 dark:text-gray-400">
            Design
          </div>
          <CodeEditor
            ref={rtlEditorRef}
            value={rtl.content}
            language={rtl.language}
            onChange={(v) => updateContent(rtl.id, v)}
            onRunRequest={() => runCell(rtl.id)}
          />
        </div>
        <div className="bg-white dark:bg-gray-800">
          <div className="border-b border-gray-100 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-700 dark:text-gray-400">
            Testbench{" "}
            {mode === "auto" && (
              <span className="text-gray-400 dark:text-gray-500">(unused in Auto Random Test mode)</span>
            )}
          </div>
          <CodeEditor
            ref={testbenchEditorRef}
            value={testbench.content}
            language={testbench.language}
            onChange={(v) => updateContent(testbench.id, v)}
            onRunRequest={() => runCell(rtl.id)}
          />
        </div>
      </div>

      {mode === "manual" && (
        <>
          <CompilationOutputPanel
            status={rtl.status}
            result={rtl.compileResult}
            simulationStatus={rtl.simulationStatus}
            onNavigateToError={handleNavigateToError}
          />

          {showManualWaveform && (
            <>
              <SignalValuesPanel
                waveform={rtl.waveform!}
                selectedTime={rtl.selectedTime ?? null}
                onSelectTime={(t) => setSelectedTime(rtl.id, t)}
              />
              <WaveformViewer
                waveform={rtl.waveform!}
                selectedTime={rtl.selectedTime ?? null}
                onSelectTime={(t) => setSelectedTime(rtl.id, t)}
              />
            </>
          )}

          {compiledOk && rtl.waveformAvailable === false && (
            <p className="border-t border-gray-100 px-3 py-2 text-xs text-gray-400 dark:border-gray-700 dark:text-gray-500">
              No waveform data — this testbench doesn't call <code>$dumpvars</code>, so there's nothing
              to show in Signal Values.
            </p>
          )}

          {compiledOk && rtl.waveformAvailable && rtl.waveformError && (
            <p className="border-t border-gray-100 px-3 py-2 text-xs text-red-600 dark:border-gray-700 dark:text-red-400">
              Couldn't load signal values: {rtl.waveformError}
            </p>
          )}
        </>
      )}

      {mode === "auto" && (
        <>
          <AutoTestPanel
            status={rtl.autoTestStatus}
            result={rtl.autoTestResult}
            onRun={(testCount, seed) => runAutoTest(rtl.id, testCount, seed)}
          />
          {showAutoWaveform && (
            <>
              <SignalValuesPanel
                waveform={rtl.waveform!}
                selectedTime={rtl.selectedTime ?? null}
                onSelectTime={(t) => setSelectedTime(rtl.id, t)}
              />
              <WaveformViewer
                waveform={rtl.waveform!}
                selectedTime={rtl.selectedTime ?? null}
                onSelectTime={(t) => setSelectedTime(rtl.id, t)}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
