import { useEffect, useState } from "react";
import { apiGetModuleBrowser } from "../../api/notebookRun";
import type { ModuleBrowserResult } from "../../types/modules";
import { useNotebookStore } from "../../state/notebookStore";

interface ModuleBrowserModalProps {
  onClose: () => void;
}

/**
 * "Modules in Notebook" panel (notebook-wide module reuse feature).
 * Deliberately simple per the feature request: a name -> cell(s) list
 * plus a duplicates warning section - no autocomplete, no graphical
 * hierarchy, no jump-to-definition yet.
 */
export function ModuleBrowserModal({ onClose }: ModuleBrowserModalProps) {
  const cells = useNotebookStore((s) => s.cells);
  const [result, setResult] = useState<ModuleBrowserResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const modules: Record<string, string> = {};
    cells.forEach((c) => {
      if (c.type === "rtl") modules[c.id] = c.content;
    });
    apiGetModuleBrowser(modules)
      .then(setResult)
      .catch((err: Error) => setError(err.message));
    // Snapshot at open time - deliberately not live-updating while the
    // modal is open, same tradeoff LoadNotebookModal makes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/30" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-lg bg-white p-4 shadow-xl dark:bg-gray-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Modules in Notebook</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200" aria-label="Close">
            ✕
          </button>
        </div>

        {error && <p className="text-sm text-red-600">Couldn't load modules: {error}</p>}

        {!error && result === null && <p className="text-sm text-gray-400">Loading…</p>}

        {!error && result !== null && result.modules.length === 0 && (
          <p className="text-sm text-gray-400">No modules defined yet.</p>
        )}

        {!error && result !== null && result.duplicates.length > 0 && (
          <div className="mb-3 rounded border border-amber-200 bg-amber-50 p-2">
            <p className="mb-1 text-xs font-semibold text-amber-800">
              Duplicate module definitions — do not run cleanly if referenced:
            </p>
            {result.duplicates.map((d) => (
              <p key={d.name} className="text-xs text-amber-700">
                <span className="font-mono font-medium">{d.name}</span> defined in:{" "}
                {d.cellIds.join(", ")}
              </p>
            ))}
          </div>
        )}

        {!error && result !== null && result.modules.length > 0 && (
          <ul className="max-h-72 divide-y divide-gray-100 overflow-y-auto dark:divide-gray-700">
            {result.modules.map((m) => (
              <li key={m.name} className="flex items-center justify-between px-1 py-1.5 text-sm">
                <span className="font-mono font-medium text-gray-800 dark:text-gray-200">{m.name}</span>
                <span className="ml-2 shrink-0 text-xs text-gray-400">
                  {m.cellIds.length > 1 ? `${m.cellIds.length} cells (duplicate)` : m.cellIds[0]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
