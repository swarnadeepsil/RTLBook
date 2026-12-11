import { useEffect, useRef } from "react";
import { NotebookShell } from "./components/notebook/NotebookShell";
import { AutosaveManager } from "./components/notebook/AutosaveManager";
import { useNotebookStore } from "./state/notebookStore";
import { apiListNotebooks } from "./api/notebooks";

function App() {
  const { addMarkdownCell, addDesignTestbenchPair, loadNotebook } = useNotebookStore();
  const initialized = useRef(false);

  // On first load: resume the most recently edited notebook if one exists
  // on the backend, otherwise seed a fresh starter notebook (which
  // AutosaveManager will then persist once its debounce elapses).
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    apiListNotebooks()
      .then((summaries) => {
        if (summaries.length > 0) {
          return loadNotebook(summaries[0].id);
        }
        addMarkdownCell();
        addDesignTestbenchPair();
      })
      .catch(() => {
        // Backend unreachable at startup - fall back to an unsaved local
        // notebook rather than leaving the UI blank. Autosave will retry
        // once saveNow() is next triggered and the backend is back.
        addMarkdownCell();
        addDesignTestbenchPair();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <NotebookShell />
      <AutosaveManager />
    </>
  );
}

export default App;
