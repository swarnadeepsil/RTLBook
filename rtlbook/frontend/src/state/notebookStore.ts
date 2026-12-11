import { create } from "zustand";
import type { MarkdownCell, NotebookCell, RTLCell, TestbenchCell } from "../types/notebook";
import { cellFromFile, cellToFile } from "../types/notebookFile";
import type { NotebookFile } from "../types/notebookFile";
import { apiCreateNotebook, apiGetNotebook, apiSaveNotebook } from "../api/notebooks";
import { apiGetSignals } from "../api/simulate";
import { apiNotebookSimulate } from "../api/notebookRun";
import { apiRunAutoTest } from "../api/autoTest";
import { adaptNotebookCompileErrors } from "../types/modules";

/**
 * Notebook/cell state slice.
 *
 * Sibling to connectionStore (M1) — kept separate on purpose so this
 * store only ever deals with notebook content and cell lifecycle, not
 * connectivity, editor-specific UI state, or (later) simulation state.
 */

const MARKDOWN_RENDER_DELAY_MS = 400;

/** In-flight run AbortControllers, keyed by (rtl) cell id. Kept outside
 * the reactive store on purpose - an AbortController isn't meaningful
 * state to re-render on, it's just a handle for cancelRun() to use.
 * Cleared whenever a run settles (success, error, or is cancelled). */
const runAbortControllers = new Map<string, AbortController>();

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

/** Renders markdown to a plain string is not enough for a "polished" cell — the
 * actual rendering to React nodes happens in MarkdownCellView. This store just
 * tracks state.
 */

/** Returns the [startIndex, endIndex] (inclusive) of the block containing `idx`.
 * A block is a single cell, or an RTL+testbench pair. */
function getBlockRange(cells: NotebookCell[], idx: number): [number, number] {
  const cell = cells[idx];
  const partnerId = cell.type !== "markdown" ? cell.metadata.linkedCellId : undefined;
  if (!partnerId) return [idx, idx];
  const partnerIdx = cells.findIndex((c) => c.id === partnerId);
  if (partnerIdx === -1) return [idx, idx];
  return [Math.min(idx, partnerIdx), Math.max(idx, partnerIdx)];
}

interface NotebookState {
  name: string;
  cells: NotebookCell[];

  /** Backend id for this notebook, or null if it hasn't been persisted yet
   * (e.g. right after "New"). Autosave/Save create it lazily on first save. */
  notebookId: string | null;
  saveStatus: "idle" | "saving" | "saved" | "error";
  saveError: string | null;
  /** Set right before loadNotebook/newNotebook/importNotebook replace state,
   * so AutosaveManager can skip the one resulting change-triggered save
   * (the content just came from the backend/a file - saving it right back
   * is redundant). Consumed by AutosaveManager, not meant for UI use. */
  suppressNextAutosave: boolean;
  clearAutosaveSuppression: () => void;

  setName: (name: string) => void;
  addMarkdownCell: () => void;
  addDesignTestbenchPair: () => void;

  updateContent: (id: string, content: string) => void;
  toggleMarkdownMode: (id: string) => void;

  deleteCell: (id: string) => void;
  moveCell: (id: string, direction: "up" | "down") => void;

  runCell: (id: string) => void;
  runAll: () => void;
  setSelectedTime: (id: string, time: number | null) => void;
  setRunMode: (id: string, mode: "manual" | "auto") => void;
  runAutoTest: (id: string, testCount: number, seed: number | null) => void;
  /** Aborts an in-flight compile/simulate or auto-test request for this
   * cell, if any, and resets its status to idle. Best-effort: the
   * backend's compile/simulate subprocess is synchronous, so this stops
   * the frontend from waiting on (and rendering) the result - it does
   * not guarantee the server-side process is killed immediately. See
   * README's Milestone 11 section for the honest explanation. */
  cancelRun: (id: string) => void;
  /** Resets a cell's run output (status/compileResult/waveform/
   * autoTestResult/etc.) back to idle without touching its content. */
  clearOutput: (id: string) => void;
  /** Reorders cells (drag-and-drop): moves the block containing
   * `draggedId` to sit immediately before the block containing
   * `targetId`, or to the end if `targetId` is null. Block-aware, same
   * as moveCell - a linked RTL+testbench pair always moves as one unit. */
  moveCellBefore: (draggedId: string, targetId: string | null) => void;

  /** Resets to a fresh, unsaved, empty notebook (does not touch the backend). */
  newNotebook: () => void;
  /** Loads a notebook by id from the backend, replacing current state. */
  loadNotebook: (id: string) => Promise<void>;
  /** Imports a parsed .rtlbook file: persists it as a new backend notebook,
   * then loads it as the active notebook. */
  importNotebook: (file: NotebookFile) => Promise<void>;
  /** Creates (if needed) or updates the backend copy of the current notebook.
   * Used by both the explicit Save button and autosave. */
  saveNow: () => Promise<void>;
  /** Saves the current content as a brand-new notebook (new backend id),
   * under the given name, and switches to editing that new copy -
   * distinct from saveNow(), which updates the existing notebook in place. */
  saveAs: (name: string) => Promise<void>;
}

export const useNotebookStore = create<NotebookState>((set, get) => ({
  name: "Untitled Notebook",
  cells: [],
  notebookId: null,
  saveStatus: "idle",
  saveError: null,
  suppressNextAutosave: false,
  clearAutosaveSuppression: () => set({ suppressNextAutosave: false }),

  setName: (name) => set({ name }),

  addMarkdownCell: () => {
    const cell: MarkdownCell = {
      id: makeId("md"),
      type: "markdown",
      metadata: {},
      status: "idle",
      mode: "edit",
      content: "## New section\n\nWrite an explanation here, then click **Run** to render it.",
    };
    set((s) => ({ cells: [...s.cells, cell] }));
  },

  addDesignTestbenchPair: () => {
    const rtlId = makeId("rtl");
    const tbId = makeId("tb");
    const rtl: RTLCell = {
      id: rtlId,
      type: "rtl",
      language: "verilog",
      metadata: { linkedCellId: tbId },
      status: "idle",
      content: "module dut (\n    input  wire clk,\n    input  wire reset\n);\n\n\nendmodule\n",
    };
    const tb: TestbenchCell = {
      id: tbId,
      type: "testbench",
      language: "verilog",
      metadata: { linkedCellId: rtlId },
      status: "idle",
      content: "module testbench;\n\n  // instantiate `dut` and drive its inputs here\n\nendmodule\n",
    };
    set((s) => ({ cells: [...s.cells, rtl, tb] }));
  },

  updateContent: (id, content) =>
    set((s) => ({
      cells: s.cells.map((c) => (c.id === id ? { ...c, content } : c)),
    })),

  toggleMarkdownMode: (id) =>
    set((s) => ({
      cells: s.cells.map((c) =>
        c.id === id && c.type === "markdown"
          ? { ...c, mode: c.mode === "edit" ? "preview" : "edit" }
          : c
      ),
    })),

  deleteCell: (id) =>
    set((s) => {
      const target = s.cells.find((c) => c.id === id);
      if (!target) return {};
      const partnerId = target.type !== "markdown" ? target.metadata.linkedCellId : undefined;
      return {
        cells: s.cells.filter((c) => c.id !== id && c.id !== partnerId),
      };
    }),

  moveCell: (id, direction) =>
    set((s) => {
      const cells = [...s.cells];
      const idx = cells.findIndex((c) => c.id === id);
      if (idx === -1) return {};

      const [start, end] = getBlockRange(cells, idx);
      const size = end - start + 1;

      if (direction === "up") {
        if (start === 0) return {};
        const [neighborStart] = getBlockRange(cells, start - 1);
        const block = cells.splice(start, size);
        cells.splice(neighborStart, 0, ...block);
      } else {
        if (end === cells.length - 1) return {};
        const [neighborStart, neighborEnd] = getBlockRange(cells, end + 1);
        const neighborSize = neighborEnd - neighborStart + 1;
        const block = cells.splice(start, size);
        const insertAt = neighborStart - size + neighborSize;
        cells.splice(insertAt, 0, ...block);
      }
      return { cells };
    }),

  runCell: (id) => {
    const { cells } = get();
    const idx = cells.findIndex((c) => c.id === id);
    if (idx === -1) return;
    const [start, end] = getBlockRange(cells, idx);
    const block = cells.slice(start, end + 1);
    const blockIds = block.map((c) => c.id);

    // Duplicate-execution guard: if any cell in this block is already
    // running - via a manual run OR an in-flight auto-test for the same
    // cell (Ctrl+Enter is bound unconditionally in both editors
    // regardless of Run Mode, so it can reach here even while
    // AutoTestPanel's own button is disabled) - ignore this call rather
    // than firing a second, overlapping request that would race with
    // the first to write this cell's result fields.
    if (block.some((c) => c.status === "running" || c.autoTestStatus === "running")) return;

    set((s) => ({
      cells: s.cells.map((c) =>
        blockIds.includes(c.id) ? { ...c, status: "running" as const } : c
      ),
    }));

    if (block.length === 1 && block[0].type === "markdown") {
      setTimeout(() => {
        set((s) => ({
          cells: s.cells.map((c) =>
            c.id === id ? { ...c, status: "success" as const, mode: "preview" as const } : c
          ),
        }));
      }, MARKDOWN_RENDER_DELAY_MS);
      return;
    }

    const rtlCell = block.find((c): c is RTLCell => c.type === "rtl");
    const testbenchCell = block.find((c): c is TestbenchCell => c.type === "testbench");
    if (!rtlCell || !testbenchCell) return;

    // Notebook-wide module reuse: every OTHER rtl cell's Design content
    // is offered as a dependency candidate. The backend's resolver only
    // pulls in what rtlCell's source actually instantiates (transitively) -
    // offering the full set here doesn't mean the full set gets compiled.
    // Never includes any other cell's testbench (there's no field for
    // it) - see apiNotebookSimulate's docstring on testbench isolation.
    const otherModules: Record<string, string> = {};
    cells.forEach((c) => {
      if (c.type === "rtl" && c.id !== rtlCell.id) {
        otherModules[c.id] = c.content;
      }
    });

    const controller = new AbortController();
    runAbortControllers.set(rtlCell.id, controller);

    apiNotebookSimulate(rtlCell.id, rtlCell.content, testbenchCell.content, otherModules, controller.signal)
      .then((result) => {
        runAbortControllers.delete(rtlCell.id);
        // Adapted into the same shape M6's CompilationOutputPanel already
        // consumes, so that panel didn't need to change for this feature.
        const compileResult = {
          success: result.compilationStatus === "success",
          stdout: result.stdout,
          stderr: result.stderr,
          errors: adaptNotebookCompileErrors(result.compileErrors, rtlCell.id),
        };
        const overallSuccess =
          result.compilationStatus === "success" && result.simulationStatus === "completed";

        set((s) => ({
          cells: s.cells.map((c) =>
            blockIds.includes(c.id)
              ? {
                  ...c,
                  status: overallSuccess ? ("success" as const) : ("error" as const),
                  compileResult,
                  simulationId: result.simulationId ?? undefined,
                  simulationStatus: result.simulationStatus,
                  waveformAvailable: result.waveformAvailable,
                  waveform: undefined,
                  waveformError: undefined,
                  selectedTime: null,
                }
              : c
          ),
        }));

        if (result.compilationStatus === "success" && result.waveformAvailable && result.simulationId) {
          apiGetSignals(result.simulationId)
            .then((waveform) => {
              set((s) => ({
                cells: s.cells.map((c) => (blockIds.includes(c.id) ? { ...c, waveform } : c)),
              }));
            })
            .catch((err: Error) => {
              set((s) => ({
                cells: s.cells.map((c) =>
                  blockIds.includes(c.id) ? { ...c, waveformError: err.message } : c
                ),
              }));
            });
        }
      })
      .catch((err: Error) => {
        runAbortControllers.delete(rtlCell.id);
        if (err.name === "AbortError") return; // cancelRun() already reset status to idle
        set((s) => ({
          cells: s.cells.map((c) =>
            blockIds.includes(c.id)
              ? {
                  ...c,
                  status: "error" as const,
                  compileResult: { success: false, stdout: "", stderr: err.message, errors: [] },
                  simulationId: undefined,
                  simulationStatus: undefined,
                  waveformAvailable: false,
                  waveform: undefined,
                  waveformError: undefined,
                  selectedTime: null,
                }
              : c
          ),
        }));
      });
  },

  setSelectedTime: (id, time) => {
    set((s) => ({
      cells: s.cells.map((c) => (c.id === id ? { ...c, selectedTime: time } : c)),
    }));
  },

  setRunMode: (id, mode) => {
    set((s) => ({
      cells: s.cells.map((c) => (c.id === id ? { ...c, runMode: mode } : c)),
    }));
  },

  runAutoTest: (id, testCount, seed) => {
    const cells = get().cells;
    const rtlCell = cells.find((c) => c.id === id && c.type === "rtl") as RTLCell | undefined;
    if (!rtlCell) return;
    // Same reasoning as runCell's guard: block if either mode's run is
    // already in flight for this cell, not just this one.
    if (rtlCell.autoTestStatus === "running" || rtlCell.status === "running") return;

    const otherModules: Record<string, string> = {};
    cells.forEach((c) => {
      if (c.type === "rtl" && c.id !== id) otherModules[c.id] = c.content;
    });

    set((s) => ({
      cells: s.cells.map((c) =>
        c.id === id
          ? { ...c, autoTestStatus: "running" as const, waveform: undefined, selectedTime: null }
          : c
      ),
    }));

    const controller = new AbortController();
    runAbortControllers.set(id, controller);

    apiRunAutoTest(id, rtlCell.content, testCount, seed, otherModules, controller.signal)
      .then((result) => {
        runAbortControllers.delete(id);
        set((s) => ({
          cells: s.cells.map((c) =>
            c.id === id
              ? {
                  ...c,
                  autoTestStatus: result.status === "success" ? ("success" as const) : ("error" as const),
                  autoTestResult: result,
                }
              : c
          ),
        }));

        // Reuses the exact same `waveform` field (and therefore the
        // exact same SignalValuesPanel/WaveformViewer components) as
        // manual-mode runs - "do not create a second waveform system".
        if (result.status === "success" && result.waveformAvailable && result.simulationId) {
          apiGetSignals(result.simulationId)
            .then((waveform) => {
              set((s) => ({
                cells: s.cells.map((c) => (c.id === id ? { ...c, waveform } : c)),
              }));
            })
            .catch((err: Error) => {
              set((s) => ({
                cells: s.cells.map((c) => (c.id === id ? { ...c, waveformError: err.message } : c)),
              }));
            });
        }
      })
      .catch((err: Error) => {
        runAbortControllers.delete(id);
        if (err.name === "AbortError") return; // cancelRun() already reset status to idle
        set((s) => ({
          cells: s.cells.map((c) =>
            c.id === id
              ? {
                  ...c,
                  autoTestStatus: "error" as const,
                  autoTestResult: {
                    status: "error",
                    errorMessage: err.message,
                    moduleName: null,
                    ports: [],
                    testsRequested: testCount,
                    testsExecuted: 0,
                    seed,
                    simulationId: null,
                    waveformAvailable: false,
                    includedCellIds: [],
                    results: [],
                    stdout: "",
                    stderr: "",
                  },
                }
              : c
          ),
        }));
      });
  },

  runAll: () => {
    const { cells, runCell, runAutoTest } = get();
    const seen = new Set<string>();
    let stagger = 0;
    // Matches AutoTestPanel's own default test count, so Run All's
    // behavior for an auto-mode cell is what a user would get clicking
    // "Generate & Run" there without changing anything.
    const DEFAULT_AUTO_TEST_COUNT = 5;

    cells.forEach((cell) => {
      if (seen.has(cell.id)) return;
      const idx = cells.findIndex((c) => c.id === cell.id);
      const [start, end] = getBlockRange(cells, idx);
      const block = cells.slice(start, end + 1);
      block.forEach((c) => seen.add(c.id));

      // A cell in Auto Random Test mode has no meaningful manual
      // testbench to run - Run All must respect that per-cell choice
      // (set via the Run Mode toggle) rather than always calling the
      // manual-mode runCell regardless of it.
      const rtlCell = block.find((c) => c.type === "rtl");
      const isAutoMode = rtlCell?.runMode === "auto";

      setTimeout(() => {
        if (isAutoMode && rtlCell) {
          runAutoTest(rtlCell.id, DEFAULT_AUTO_TEST_COUNT, null);
        } else {
          runCell(cell.id);
        }
      }, stagger);
      stagger += 150;
    });
  },

  newNotebook: () => {
    set({
      name: "Untitled Notebook",
      cells: [],
      notebookId: null,
      saveStatus: "idle",
      saveError: null,
      suppressNextAutosave: true,
    });
  },

  loadNotebook: async (id) => {
    const file = await apiGetNotebook(id);
    set({
      name: file.metadata.name,
      cells: file.cells.map(cellFromFile),
      notebookId: file.metadata.id,
      saveStatus: "saved",
      saveError: null,
      suppressNextAutosave: true,
    });
  },

  importNotebook: async (file) => {
    // Persist the imported content as a brand-new backend notebook rather
    // than reusing metadata.id from the file - that id came from whoever
    // exported it and could collide with (or be confused for) an existing
    // notebook on this backend.
    const fileCells = file.cells;
    const created = await apiCreateNotebook(file.metadata.name, fileCells);
    set({
      name: created.metadata.name,
      cells: created.cells.map(cellFromFile),
      notebookId: created.metadata.id,
      saveStatus: "saved",
      saveError: null,
      suppressNextAutosave: true,
    });
  },

  saveNow: async () => {
    const { name, cells, notebookId } = get();
    set({ saveStatus: "saving", saveError: null });
    try {
      const fileCells = cells.map(cellToFile);
      const saved = notebookId
        ? await apiSaveNotebook(notebookId, name, fileCells)
        : await apiCreateNotebook(name, fileCells);
      set({ notebookId: saved.metadata.id, saveStatus: "saved" });
    } catch (err) {
      set({ saveStatus: "error", saveError: (err as Error).message });
    }
  },

  saveAs: async (name) => {
    const { cells } = get();
    set({ saveStatus: "saving", saveError: null });
    try {
      const fileCells = cells.map(cellToFile);
      const created = await apiCreateNotebook(name, fileCells);
      // Suppress the autosave that would otherwise immediately fire from
      // the name/notebookId change below - same pattern as loadNotebook.
      set({
        name,
        notebookId: created.metadata.id,
        saveStatus: "saved",
        suppressNextAutosave: true,
      });
    } catch (err) {
      set({ saveStatus: "error", saveError: (err as Error).message });
    }
  },

  cancelRun: (id) => {
    const controller = runAbortControllers.get(id);
    if (controller) {
      controller.abort();
      runAbortControllers.delete(id);
    }
    set((s) => ({
      cells: s.cells.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c };
        if (next.status === "running") next.status = "idle";
        if (next.type !== "markdown" && next.autoTestStatus === "running") {
          next.autoTestStatus = "idle";
        }
        return next;
      }),
    }));
  },

  clearOutput: (id) => {
    set((s) => ({
      cells: s.cells.map((c) => {
        if (c.id !== id) return c;
        if (c.type === "markdown") {
          return { ...c, status: "idle" as const, mode: "edit" as const, output: undefined };
        }
        return {
          ...c,
          status: "idle" as const,
          output: undefined,
          compileResult: undefined,
          simulationId: undefined,
          simulationStatus: undefined,
          waveformAvailable: undefined,
          waveform: undefined,
          waveformError: undefined,
          selectedTime: null,
          autoTestStatus: "idle" as const,
          autoTestResult: undefined,
        };
      }),
    }));
  },

  moveCellBefore: (draggedId, targetId) => {
    if (draggedId === targetId) return;
    set((s) => {
      const cells = [...s.cells];
      const draggedIdx = cells.findIndex((c) => c.id === draggedId);
      if (draggedIdx === -1) return {};
      const [dStart, dEnd] = getBlockRange(cells, draggedIdx);
      const block = cells.splice(dStart, dEnd - dStart + 1);

      if (targetId === null) {
        cells.push(...block);
        return { cells };
      }

      const targetIdx = cells.findIndex((c) => c.id === targetId);
      if (targetIdx === -1) {
        // target was part of the dragged block itself (e.g. dropping a
        // pair's testbench half onto its own design half) - no-op,
        // restore original order
        cells.splice(dStart, 0, ...block);
        return { cells };
      }
      const [tStart] = getBlockRange(cells, targetIdx);
      cells.splice(tStart, 0, ...block);
      return { cells };
    });
  },
}));
