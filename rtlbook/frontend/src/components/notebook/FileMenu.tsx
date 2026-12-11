import { useEffect, useRef, useState } from "react";
import { useNotebookStore } from "../../state/notebookStore";
import { downloadNotebook, readNotebookFile } from "../../state/notebookFileIO";
import { NotebookFileError } from "../../types/notebookFile";
import { LoadNotebookModal } from "./LoadNotebookModal";

export function FileMenu() {
  const [open, setOpen] = useState(false);
  const [showLoadModal, setShowLoadModal] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { name, cells, notebookId, newNotebook, saveNow, saveAs, setName, importNotebook } =
    useNotebookStore();

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleNew() {
    if (cells.length > 0 && !confirm("Start a new notebook? Unsaved changes to the current one will be lost.")) {
      return;
    }
    newNotebook();
    setOpen(false);
  }

  function handleSave() {
    saveNow();
    setOpen(false);
  }

  function handleSaveAs() {
    const proposed = window.prompt("Save as new notebook named:", `${name} copy`);
    setOpen(false);
    if (proposed === null || proposed.trim() === "") return; // cancelled
    saveAs(proposed.trim());
  }

  function handleRename() {
    const proposed = window.prompt("Rename notebook:", name);
    setOpen(false);
    if (proposed === null || proposed.trim() === "") return; // cancelled
    setName(proposed.trim());
  }

  function handleExport() {
    // createdAt isn't tracked in local state (only the backend copy has
    // it) - fine, export just stamps a fresh one for a never-saved
    // notebook; a previously-saved notebook's real createdAt is only
    // relevant to the backend's own record-keeping, not the exported copy.
    downloadNotebook(name, cells, notebookId, null);
    setOpen(false);
  }

  function handleImportClick() {
    fileInputRef.current?.click();
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file later
    if (!file) return;
    try {
      const parsed = await readNotebookFile(file);
      await importNotebook(parsed);
      setImportError(null);
      setOpen(false);
    } catch (err) {
      setImportError(err instanceof NotebookFileError ? err.message : "Could not import this file.");
    }
  }

  const itemClass =
    "block w-full px-3 py-2 text-left text-sm hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700";

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        title="File operations (new, save, load, import/export)"
        className="inline-flex items-center gap-1 rounded bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-200 dark:ring-gray-600 dark:hover:bg-gray-700"
      >
        File
      </button>

      {open && (
        <div className="absolute left-0 z-10 mt-1 w-56 rounded-md border border-gray-200 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-800">
          <button onClick={handleNew} title="Start a new, empty notebook (Ctrl+N not bound - use this menu)" className={itemClass}>
            New
          </button>
          <button onClick={handleSave} title="Save (Ctrl+S)" className={itemClass}>
            Save
          </button>
          <button onClick={handleSaveAs} title="Save the current content as a new, separate notebook" className={itemClass}>
            Save As…
          </button>
          <button onClick={handleRename} title="Rename this notebook" className={itemClass}>
            Rename…
          </button>
          <button
            onClick={() => {
              setShowLoadModal(true);
              setOpen(false);
            }}
            title="Open a previously saved notebook"
            className={itemClass}
          >
            Load…
          </button>
          <div className="my-1 border-t border-gray-100 dark:border-gray-700" />
          <button onClick={handleExport} title="Download this notebook as a .rtlbook file" className={itemClass}>
            Export .rtlbook
          </button>
          <button onClick={handleImportClick} title="Load a .rtlbook file from disk" className={itemClass}>
            Import .rtlbook…
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".rtlbook,application/json"
        className="hidden"
        onChange={handleFileSelected}
      />

      {importError && (
        <div className="absolute left-0 z-10 mt-1 w-64 rounded border border-red-200 bg-red-50 p-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {importError}
          <button onClick={() => setImportError(null)} className="ml-2 underline">
            Dismiss
          </button>
        </div>
      )}

      {showLoadModal && <LoadNotebookModal onClose={() => setShowLoadModal(false)} />}
    </div>
  );
}
