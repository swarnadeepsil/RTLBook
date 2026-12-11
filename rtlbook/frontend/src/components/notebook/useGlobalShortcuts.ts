import { useEffect } from "react";
import { useNotebookStore } from "../../state/notebookStore";

interface UseGlobalShortcutsOptions {
  onToggleExplorer: () => void;
}

/**
 * App-wide keyboard shortcuts (item 8), separate from Monaco's own
 * per-editor shortcuts (Ctrl+Enter to run a cell, added in M3, and left
 * untouched - it's bound directly on each editor instance, not here).
 *
 * - Ctrl/Cmd+S: save the notebook (preventDefault so the browser's own
 *   "Save Page As" dialog doesn't open instead)
 * - Ctrl/Cmd+Shift+Enter: run all cells
 * - Ctrl/Cmd+B: toggle the notebook explorer sidebar
 *
 * Deliberately does NOT intercept plain Enter, Escape, or arrow keys -
 * those stay as normal browser/editor behavior; this only claims
 * combinations no editor or form control would otherwise use.
 */
export function useGlobalShortcuts({ onToggleExplorer }: UseGlobalShortcutsOptions) {
  const saveNow = useNotebookStore((s) => s.saveNow);
  const runAll = useNotebookStore((s) => s.runAll);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveNow();
      } else if (e.key === "Enter" && e.shiftKey) {
        e.preventDefault();
        runAll();
      } else if (e.key.toLowerCase() === "b") {
        e.preventDefault();
        onToggleExplorer();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [saveNow, runAll, onToggleExplorer]);
}
