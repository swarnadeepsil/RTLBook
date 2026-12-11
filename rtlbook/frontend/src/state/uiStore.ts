import { create } from "zustand";

/** Sibling to connectionStore/themeStore - UI chrome state that isn't
 * notebook content and isn't worth persisting, so plain in-memory
 * zustand state is enough (unlike themeStore, which persists). */
interface UiState {
  explorerOpen: boolean;
  toggleExplorer: () => void;
  setExplorerOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  explorerOpen: false,
  toggleExplorer: () => set({ explorerOpen: !get().explorerOpen }),
  setExplorerOpen: (open) => set({ explorerOpen: open }),
}));
