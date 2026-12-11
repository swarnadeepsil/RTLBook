import { Toolbar } from "./Toolbar";
import { CellList } from "./CellList";
import { StatusBar } from "./StatusBar";
import { NotebookExplorer } from "./NotebookExplorer";
import { useUiStore } from "../../state/uiStore";
import { useGlobalShortcuts } from "./useGlobalShortcuts";

export function NotebookShell() {
  const { explorerOpen, toggleExplorer, setExplorerOpen } = useUiStore();
  useGlobalShortcuts({ onToggleExplorer: toggleExplorer });

  return (
    <div className="flex h-screen flex-col bg-gray-50 dark:bg-gray-950">
      <Toolbar />
      <div className="flex min-h-0 flex-1">
        {explorerOpen && <NotebookExplorer onClose={() => setExplorerOpen(false)} />}
        <main className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-5xl px-4 py-6">
            <CellList />
          </div>
        </main>
      </div>
      <StatusBar />
    </div>
  );
}
