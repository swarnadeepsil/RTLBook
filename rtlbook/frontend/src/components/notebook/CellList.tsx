import { useState, type ReactNode } from "react";
import { useNotebookStore } from "../../state/notebookStore";
import type { RTLCell, TestbenchCell } from "../../types/notebook";
import { MarkdownCellView } from "../cells/MarkdownCellView";
import { DesignTestbenchCell } from "../cells/DesignTestbenchCell";

/** Wraps one rendered block (a markdown cell or an RTL+testbench pair)
 * with a drag handle and drop target - item 7 (cell drag-and-drop).
 * Kept entirely in CellList rather than touching MarkdownCellView/
 * DesignTestbenchCell: those components don't need to know reordering
 * exists at all, and the handle-only-draggable pattern avoids fighting
 * with text selection inside the cell's own editors/buttons (only the
 * small grip icon is draggable, not the whole card). */
function DraggableBlock({
  primaryId,
  draggedId,
  dragOverId,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  children,
}: {
  primaryId: string;
  draggedId: string | null;
  dragOverId: string | null;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  onDragOver: (id: string) => void;
  onDragLeave: (id: string) => void;
  onDrop: (id: string) => void;
  children: ReactNode;
}) {
  const isDropTarget = dragOverId === primaryId && draggedId !== null && draggedId !== primaryId;
  return (
    <div id={`cell-${primaryId}`}>
      <div
        draggable
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          onDragStart(primaryId);
        }}
        onDragEnd={onDragEnd}
        title="Drag to reorder"
        className="flex h-4 cursor-grab items-center justify-center rounded-t border border-b-0 border-gray-200 bg-gray-50 text-[10px] text-gray-300 hover:text-gray-500 active:cursor-grabbing dark:border-gray-700 dark:bg-gray-800 dark:text-gray-600"
      >
        ⠿⠿⠿
      </div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          onDragOver(primaryId);
        }}
        onDragLeave={() => onDragLeave(primaryId)}
        onDrop={(e) => {
          e.preventDefault();
          onDrop(primaryId);
        }}
        className={`rounded-b-lg ${isDropTarget ? "ring-2 ring-blue-400" : ""}`}
      >
        {children}
      </div>
    </div>
  );
}

export function CellList() {
  const cells = useNotebookStore((s) => s.cells);
  const moveCellBefore = useNotebookStore((s) => s.moveCellBefore);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  if (cells.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-300 p-10 text-center text-sm text-gray-400 dark:border-gray-700 dark:text-gray-500">
        This notebook is empty. Use <span className="font-medium">New Cell</span> above to add a
        markdown or RTL + testbench cell.
      </div>
    );
  }

  function handleDrop(targetId: string) {
    if (draggedId) moveCellBefore(draggedId, targetId);
    setDraggedId(null);
    setDragOverId(null);
  }

  const rendered: ReactNode[] = [];
  const consumed = new Set<string>();

  cells.forEach((cell, idx) => {
    if (consumed.has(cell.id)) return;

    if (cell.type === "markdown") {
      rendered.push(
        <DraggableBlock
          key={cell.id}
          primaryId={cell.id}
          draggedId={draggedId}
          dragOverId={dragOverId}
          onDragStart={setDraggedId}
          onDragEnd={() => setDraggedId(null)}
          onDragOver={setDragOverId}
          onDragLeave={(id) => setDragOverId((prev) => (prev === id ? null : prev))}
          onDrop={handleDrop}
        >
          <MarkdownCellView cell={cell} canMoveUp={idx > 0} canMoveDown={idx < cells.length - 1} />
        </DraggableBlock>
      );
      return;
    }

    // rtl/testbench: find its partner and render the pair as one block
    const partnerId = cell.metadata.linkedCellId;
    const partner = partnerId ? cells.find((c) => c.id === partnerId) : undefined;

    if (cell.type === "rtl" && partner && partner.type === "testbench") {
      consumed.add(cell.id);
      consumed.add(partner.id);
      const partnerIdx = cells.findIndex((c) => c.id === partner.id);
      const blockStart = Math.min(idx, partnerIdx);
      const blockEnd = Math.max(idx, partnerIdx);
      rendered.push(
        <DraggableBlock
          key={cell.id}
          primaryId={cell.id}
          draggedId={draggedId}
          dragOverId={dragOverId}
          onDragStart={setDraggedId}
          onDragEnd={() => setDraggedId(null)}
          onDragOver={setDragOverId}
          onDragLeave={(id) => setDragOverId((prev) => (prev === id ? null : prev))}
          onDrop={handleDrop}
        >
          <DesignTestbenchCell
            rtl={cell as RTLCell}
            testbench={partner as TestbenchCell}
            canMoveUp={blockStart > 0}
            canMoveDown={blockEnd < cells.length - 1}
          />
        </DraggableBlock>
      );
      return;
    }

    // Fallback: an rtl/testbench cell with no valid partner. Shouldn't
    // happen given how cells are created today, but rendered plainly
    // rather than silently dropped in case a future milestone creates
    // unpaired code cells.
    consumed.add(cell.id);
    rendered.push(
      <div
        key={cell.id}
        className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300"
      >
        Unpaired {cell.type} cell (id: {cell.id}) — no linked partner found.
      </div>
    );
  });

  return (
    <div className="space-y-4">
      {rendered}
      {/* End-of-list drop zone - lets the user drop a block after the
          last item, not just "before" an existing one. */}
      {draggedId && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverId("__end__");
          }}
          onDragLeave={() => setDragOverId((prev) => (prev === "__end__" ? null : prev))}
          onDrop={(e) => {
            e.preventDefault();
            moveCellBefore(draggedId, null);
            setDraggedId(null);
            setDragOverId(null);
          }}
          className={`rounded border-2 border-dashed py-3 text-center text-xs ${
            dragOverId === "__end__"
              ? "border-blue-400 text-blue-500"
              : "border-transparent text-transparent"
          }`}
        >
          Drop here to move to the end
        </div>
      )}
    </div>
  );
}
