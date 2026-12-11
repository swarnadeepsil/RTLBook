import { useEffect, useState } from "react";
import { apiListNotebooks } from "../../api/notebooks";
import type { NotebookSummary } from "../../types/notebookFile";
import { useNotebookStore } from "../../state/notebookStore";

interface LoadNotebookModalProps {
  onClose: () => void;
}

export function LoadNotebookModal({ onClose }: LoadNotebookModalProps) {
  const [notebooks, setNotebooks] = useState<NotebookSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loadNotebook = useNotebookStore((s) => s.loadNotebook);

  useEffect(() => {
    apiListNotebooks()
      .then(setNotebooks)
      .catch((err: Error) => setError(err.message));
  }, []);

  async function handlePick(id: string) {
    await loadNotebook(id);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/30"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg bg-white p-4 shadow-xl dark:bg-gray-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Load Notebook</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200" aria-label="Close">
            ✕
          </button>
        </div>

        {error && <p className="text-sm text-red-600">Couldn't load notebooks: {error}</p>}

        {!error && notebooks === null && (
          <p className="text-sm text-gray-400">Loading…</p>
        )}

        {!error && notebooks !== null && notebooks.length === 0 && (
          <p className="text-sm text-gray-400">No saved notebooks yet.</p>
        )}

        {!error && notebooks !== null && notebooks.length > 0 && (
          <ul className="max-h-72 divide-y divide-gray-100 overflow-y-auto dark:divide-gray-700">
            {notebooks.map((nb) => (
              <li key={nb.id}>
                <button
                  onClick={() => handlePick(nb.id)}
                  className="flex w-full items-center justify-between px-2 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  <span className="truncate font-medium text-gray-800 dark:text-gray-200">{nb.name}</span>
                  <span className="ml-2 shrink-0 text-xs text-gray-400">
                    {new Date(nb.updatedAt).toLocaleString()}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
