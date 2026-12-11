import { useNotebookStore } from "../../state/notebookStore";
import { BackendStatus } from "./BackendStatus";

const SAVE_STATUS_TEXT: Record<string, string> = {
  idle: "",
  saving: "Saving…",
  saved: "All changes saved",
  error: "Save failed",
};

/**
 * Bottom status bar (item 15), consolidating notebook-wide state that
 * doesn't belong to any one cell: backend connectivity, cell/error
 * counts, an aggregate "is anything running" indicator (item 16), and
 * save status. Error count is clickable and scrolls to the first
 * errored cell - a notebook-wide complement to M6's within-cell
 * click-to-line navigation (item 14).
 */
export function StatusBar() {
  const { cells, saveStatus } = useNotebookStore();

  // A cell's *active* run state depends on its Run Mode: an auto-mode
  // cell's real status lives in autoTestStatus, not status (which just
  // holds whatever its last manual run left behind, if any) - same
  // distinction runAll() has to make. Missing this would mean an
  // auto-mode cell that's actually running/errored is invisible here.
  function isActive(c: (typeof cells)[number], kind: "running" | "error"): boolean {
    if (c.type === "markdown") return c.status === kind;
    const mode = c.runMode ?? "manual";
    const active = mode === "auto" ? c.autoTestStatus : c.status;
    return active === kind;
  }

  const errorCells = cells.filter((c) => c.type !== "markdown" && isActive(c, "error"));
  const runningCells = cells.filter((c) => isActive(c, "running"));
  const cellCount = cells.filter((c) => c.type === "markdown" || c.type === "rtl").length;

  function jumpToFirstError() {
    const target = errorCells[0];
    if (!target) return;
    document.getElementById(`cell-${target.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <footer className="flex items-center justify-between border-t border-gray-200 bg-white px-4 py-1.5 text-xs dark:border-gray-700 dark:bg-gray-900">
      <div className="flex items-center gap-4">
        <BackendStatus />
        <span className="text-gray-400 dark:text-gray-500" title="Cells in this notebook">
          {cellCount} cell{cellCount === 1 ? "" : "s"}
        </span>
        {runningCells.length > 0 && (
          <span className="text-blue-600 dark:text-blue-400" title="Currently running">
            ● Simulating ({runningCells.length})
          </span>
        )}
        {errorCells.length > 0 && (
          <button
            onClick={jumpToFirstError}
            className="text-red-600 hover:underline dark:text-red-400"
            title="Jump to the first cell with an error"
          >
            ✗ {errorCells.length} error{errorCells.length === 1 ? "" : "s"}
          </button>
        )}
      </div>
      <span
        className={`text-gray-400 dark:text-gray-500 ${saveStatus === "error" ? "text-red-500 dark:text-red-400" : ""}`}
      >
        {SAVE_STATUS_TEXT[saveStatus]}
      </span>
    </footer>
  );
}
