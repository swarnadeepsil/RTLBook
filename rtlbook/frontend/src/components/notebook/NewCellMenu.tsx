import { useState, useRef, useEffect } from "react";
import { useNotebookStore } from "../../state/notebookStore";

export function NewCellMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { addMarkdownCell, addDesignTestbenchPair } = useNotebookStore();

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        title="Add a new cell"
        className="inline-flex items-center gap-1 rounded bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-200 dark:ring-gray-600 dark:hover:bg-gray-700"
      >
        + New Cell
      </button>
      {open && (
        <div className="absolute right-0 z-10 mt-1 w-56 rounded-md border border-gray-200 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-800">
          <button
            onClick={() => {
              addMarkdownCell();
              setOpen(false);
            }}
            className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            <span className="font-medium">Markdown</span>
            <span className="block text-xs text-gray-400 dark:text-gray-500">Explanatory text</span>
          </button>
          <button
            onClick={() => {
              addDesignTestbenchPair();
              setOpen(false);
            }}
            className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            <span className="font-medium">RTL + Testbench</span>
            <span className="block text-xs text-gray-400 dark:text-gray-500">Side-by-side design and testbench</span>
          </button>
        </div>
      )}
    </div>
  );
}
