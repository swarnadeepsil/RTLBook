import { create } from "zustand";

/**
 * UI-state slice for M1: tracks connectivity to the FastAPI backend.
 *
 * Later milestones will add sibling stores (notebookStore, editorStore,
 * simulationStore) rather than growing this one — state stays modular
 * and each slice owns a single concern.
 */
type ConnectionStatus = "idle" | "checking" | "connected" | "error";

interface ConnectionState {
  status: ConnectionStatus;
  message: string | null;
  setStatus: (status: ConnectionStatus, message?: string | null) => void;
}

export const useConnectionStore = create<ConnectionState>((set) => ({
  status: "idle",
  message: null,
  setStatus: (status, message = null) => set({ status, message }),
}));
