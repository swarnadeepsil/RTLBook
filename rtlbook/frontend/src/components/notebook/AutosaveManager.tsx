import { useEffect, useRef } from "react";
import { useNotebookStore } from "../../state/notebookStore";

const AUTOSAVE_DEBOUNCE_MS = 1200;

/**
 * Watches name/cells and debounces a save call after edits settle.
 * Deliberately a separate component with no rendered output rather than
 * logic bolted onto Toolbar/NotebookShell - autosave is a background
 * concern, not a UI concern, and keeping it isolated means it can be
 * unit-tested or disabled independently later.
 */
export function AutosaveManager() {
  const name = useNotebookStore((s) => s.name);
  const cells = useNotebookStore((s) => s.cells);
  const saveNow = useNotebookStore((s) => s.saveNow);
  const suppressNextAutosave = useNotebookStore((s) => s.suppressNextAutosave);
  const clearAutosaveSuppression = useNotebookStore((s) => s.clearAutosaveSuppression);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirstRun = useRef(true);

  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    if (suppressNextAutosave) {
      clearAutosaveSuppression();
      return;
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      saveNow();
    }, AUTOSAVE_DEBOUNCE_MS);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, cells]);

  return null;
}
