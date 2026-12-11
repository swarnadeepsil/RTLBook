import type { MarkdownCell } from "../../types/notebook";
import { useNotebookStore } from "../../state/notebookStore";
import { StatusBadge } from "./StatusBadge";
import { CellControls } from "./CellControls";
import { renderMarkdown } from "./markdownRenderer";

interface MarkdownCellViewProps {
  cell: MarkdownCell;
  canMoveUp: boolean;
  canMoveDown: boolean;
}

export function MarkdownCellView({ cell, canMoveUp, canMoveDown }: MarkdownCellViewProps) {
  const { updateContent, toggleMarkdownMode, deleteCell, moveCell, runCell, clearOutput } =
    useNotebookStore();

  return (
    <div className="rounded-lg border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
      <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-3 py-2 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-700 dark:text-slate-300">
            Markdown
          </span>
          <StatusBadge status={cell.status} label={cell.status === "success" ? "Rendered" : undefined} />
        </div>
        <CellControls
          onRun={() => runCell(cell.id)}
          onDelete={() => deleteCell(cell.id)}
          onMoveUp={() => moveCell(cell.id, "up")}
          onMoveDown={() => moveCell(cell.id, "down")}
          onClear={() => clearOutput(cell.id)}
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          running={cell.status === "running"}
        />
      </div>

      <div className="p-3">
        {cell.mode === "edit" ? (
          <textarea
            value={cell.content}
            onChange={(e) => updateContent(cell.id, e.target.value)}
            rows={4}
            className="w-full resize-y rounded border border-gray-200 p-2 font-mono text-sm focus:border-blue-400 focus:outline-none dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
            placeholder="Write markdown, then click Run to render it…"
          />
        ) : (
          <div
            onClick={() => toggleMarkdownMode(cell.id)}
            className="cursor-text dark:text-gray-200"
            title="Click to edit"
          >
            {renderMarkdown(cell.content)}
          </div>
        )}
      </div>
    </div>
  );
}
