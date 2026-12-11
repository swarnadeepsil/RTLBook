import { useNotebookStore } from "../../state/notebookStore";
import { useUiStore } from "../../state/uiStore";
import { NewCellMenu } from "./NewCellMenu";
import { FileMenu } from "./FileMenu";
import { ModuleBrowserModal } from "./ModuleBrowserModal";
import { ThemeToggle } from "./ThemeToggle";
import { useState } from "react";

const SAVE_STATUS_TEXT: Record<string, string> = {
  idle: "",
  saving: "Saving…",
  saved: "All changes saved",
  error: "Save failed",
};

export function Toolbar() {
  const { name, setName, runAll, saveStatus, saveError } = useNotebookStore();
  const { explorerOpen, toggleExplorer } = useUiStore();
  const [showModuleBrowser, setShowModuleBrowser] = useState(false);

  const statusColor =
    saveStatus === "error" ? "text-red-500" : saveStatus === "saving" ? "text-gray-400" : "text-gray-400";

  return (
    <div className="sticky top-0 z-20 border-b border-gray-200 bg-white/95 backdrop-blur dark:border-gray-700 dark:bg-gray-900/95">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            onClick={toggleExplorer}
            title={`${explorerOpen ? "Hide" : "Show"} notebook explorer (Ctrl+B)`}
            className="shrink-0 rounded px-2 py-1.5 text-sm text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
            aria-label="Toggle notebook explorer"
          >
            ☰
          </button>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            title="Notebook name - click to edit"
            className="min-w-0 flex-1 truncate rounded border border-transparent px-2 py-1 text-lg font-semibold text-gray-900 hover:border-gray-200 focus:border-blue-400 focus:outline-none dark:text-gray-100 dark:hover:border-gray-700"
            aria-label="Notebook title"
          />
          {saveStatus !== "idle" && (
            <span className={`shrink-0 text-xs ${statusColor}`} title={saveError ?? undefined}>
              {SAVE_STATUS_TEXT[saveStatus]}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <FileMenu />
          <button
            onClick={() => setShowModuleBrowser(true)}
            title="Modules defined across this notebook"
            className="inline-flex items-center gap-1 rounded bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-200 dark:ring-gray-600 dark:hover:bg-gray-700"
          >
            Modules
          </button>
          <button
            onClick={runAll}
            title="Run every cell (Ctrl+Shift+Enter)"
            className="inline-flex items-center gap-1 rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            ▶▶ Run All
          </button>
          <NewCellMenu />
          <ThemeToggle />
        </div>
      </div>
      {showModuleBrowser && <ModuleBrowserModal onClose={() => setShowModuleBrowser(false)} />}
    </div>
  );
}
