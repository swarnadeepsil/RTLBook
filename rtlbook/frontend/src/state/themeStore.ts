import { create } from "zustand";

/**
 * App-wide theme preference (Milestone 11). Not notebook content - this
 * is a UI preference, so localStorage is the right place for it (not
 * the notebook store/backend), same reasoning as a real desktop app
 * remembering its window theme independent of any open document.
 *
 * Monaco's editor theme is intentionally NOT tied to this - it stays
 * "vs-dark" regardless, the same way most IDEs keep a dark code pane
 * available even with a light chrome theme. Only the app shell/chrome
 * (toolbar, cell cards, panels, status bar) responds to this toggle.
 */

type Theme = "light" | "dark";

const STORAGE_KEY = "rtlbook-theme";

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "light";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "light" || stored === "dark") return stored;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyThemeClass(theme: Theme) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", theme === "dark");
}

interface ThemeState {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: getInitialTheme(),

  toggleTheme: () => {
    const next: Theme = get().theme === "light" ? "dark" : "light";
    get().setTheme(next);
  },

  setTheme: (theme) => {
    applyThemeClass(theme);
    window.localStorage.setItem(STORAGE_KEY, theme);
    set({ theme });
  },
}));

// Apply the initial theme immediately on module load (before first
// render), so there's no light-mode flash if the stored/OS preference
// is dark.
applyThemeClass(useThemeStore.getState().theme);
