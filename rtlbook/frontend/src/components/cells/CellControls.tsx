interface CellControlsProps {
  onRun: () => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  runLabel?: string;
  running?: boolean;
  /** Item 11: shown only while `running` is true. Optional since not
   * every cell type has a cancellable run (markdown's "run" is an
   * instant local render, nothing to cancel). */
  onStop?: () => void;
  /** Item 12: resets this cell's output back to idle without deleting
   * its content. Optional for the same reason as onStop. */
  onClear?: () => void;
}

const buttonBase =
  "inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors disabled:opacity-30 disabled:cursor-not-allowed";

export function CellControls({
  onRun,
  onDelete,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  runLabel = "Run",
  running = false,
  onStop,
  onClear,
}: CellControlsProps) {
  return (
    <div className="flex items-center gap-1">
      {running && onStop ? (
        <button
          onClick={onStop}
          className={`${buttonBase} bg-red-600 text-white hover:bg-red-700`}
          title="Stop this run (Milestone 11: stops the frontend from waiting on it; see README for the server-side caveat)"
        >
          ■ Stop
        </button>
      ) : (
        <button
          onClick={onRun}
          disabled={running}
          className={`${buttonBase} bg-blue-600 text-white hover:bg-blue-700`}
          title={`${runLabel} (Ctrl+Enter)`}
        >
          ▶ {running ? "Running…" : runLabel}
        </button>
      )}
      {onClear && (
        <button
          onClick={onClear}
          disabled={running}
          className={`${buttonBase} text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700`}
          title="Clear this cell's output"
        >
          Clear
        </button>
      )}
      <button
        onClick={onMoveUp}
        disabled={!canMoveUp}
        className={`${buttonBase} text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700`}
        title="Move up"
      >
        ↑
      </button>
      <button
        onClick={onMoveDown}
        disabled={!canMoveDown}
        className={`${buttonBase} text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700`}
        title="Move down"
      >
        ↓
      </button>
      <button
        onClick={onDelete}
        className={`${buttonBase} text-red-500 hover:bg-red-50 dark:hover:bg-red-950`}
        title="Delete cell"
      >
        🗑
      </button>
    </div>
  );
}
