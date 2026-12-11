import { useEffect, useState } from "react";
import { apiListNotebooks } from "../../api/notebooks";
import type { NotebookSummary } from "../../types/notebookFile";
import { useNotebookStore } from "../../state/notebookStore";

interface NotebookExplorerProps {
  onClose: () => void;
}

/**
 * Persistent file/notebook explorer (item 1), replacing the M4
 * Load-notebook modal's job with an always-available panel more in
 * keeping with an IDE's file tree, rather than a one-shot dialog.
 * Resizable via the native CSS `resize` handle on its right edge (item
 * 18) - same technique CodeEditor uses for vertical resize (M3).
 */
export function NotebookExplorer({ onClose }: NotebookExplorerProps) {
  const [notebooks, setNotebooks] = useState<NotebookSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { notebookId, loadNotebook, saveStatus } = useNotebookStore();

  function refresh() {
    apiListNotebooks()
      .then(setNotebooks)
      .catch((err: Error) => setError(err.message));
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refresh the list once a save completes, so a newly-created or
  // renamed notebook shows up without the user having to reopen this
  // panel manually.
  useEffect(() => {
    if (saveStatus === "saved") refresh();
  }, [saveStatus]);

  return (
    <div
      className="flex h-full min-w-[160px] max-w-[480px] flex-col overflow-auto border-r border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900"
      style={{ width: 220, resize: "horizontal" }}
    >
      <div className="flex items-center justify-between border-b border-gray-200 px-3 py-2 dark:border-gray-700">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Notebooks
        </span>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
          title="Hide explorer (Ctrl+B)"
          aria-label="Hide explorer"
        >
          ✕
        </button>
      </div>

      {error && <p className="p-2 text-xs text-red-600 dark:text-red-400">Couldn't load: {error}</p>}
      {!error && notebooks === null && <p className="p-2 text-xs text-gray-400">Loading…</p>}
      {!error && notebooks !== null && notebooks.length === 0 && (
        <p className="p-2 text-xs text-gray-400">No saved notebooks yet.</p>
      )}

      {!error && notebooks !== null && notebooks.length > 0 && (
        <ul className="flex-1 divide-y divide-gray-100 dark:divide-gray-800">
          {notebooks.map((nb) => (
            <li key={nb.id}>
              <button
                onClick={() => loadNotebook(nb.id)}
                title={`${nb.name} — last saved ${new Date(nb.updatedAt).toLocaleString()}`}
                className={`block w-full truncate px-3 py-2 text-left text-xs ${
                  nb.id === notebookId
                    ? "bg-blue-100 font-medium text-blue-800 dark:bg-blue-900/40 dark:text-blue-200"
                    : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
                }`}
              >
                {nb.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
