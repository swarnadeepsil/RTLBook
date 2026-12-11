import { useState } from "react";
import type { ParsedSignal } from "../../types/waveform";
import { buildSignalTree, type SignalTreeNode } from "./signalValueUtils";

interface SignalTreeProps {
  signals: ParsedSignal[];
  selected: Set<string>;
  onToggle: (fullName: string) => void;
}

/**
 * Reusable hierarchical signal selector. Selection is keyed by
 * `fullName`, not `id`: a net wired straight through a port shares one
 * VCD id across multiple hierarchical signals (see the VcdParser
 * docstring on aliasing), and the user needs to be able to pick
 * "testbench.clk" without that also selecting "testbench.u_dut.clk" as
 * a redundant duplicate column.
 */
export function SignalTree({ signals, selected, onToggle }: SignalTreeProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(signals.filter((s) => s.hierarchy.length <= 1).map((s) => s.hierarchy.join(".")))
  );

  const types = Array.from(new Set(signals.map((s) => s.type).filter((t): t is string => !!t))).sort();
  const tree = buildSignalTree(signals);
  const searching = searchQuery.trim().length > 0;
  const query = searchQuery.trim().toLowerCase();

  function matches(sig: ParsedSignal): boolean {
    if (typeFilter !== "all" && sig.type !== typeFilter) return false;
    if (searching && !sig.fullName.toLowerCase().includes(query)) return false;
    return true;
  }

  function nodeHasMatch(node: SignalTreeNode): boolean {
    if (node.signals.some(matches)) return true;
    return node.children.some(nodeHasMatch);
  }

  function toggleExpand(path: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function renderNode(node: SignalTreeNode, depth: number) {
    const visibleSignals = node.signals.filter(matches);
    const visibleChildren = node.children.filter(nodeHasMatch);
    if (node.path && visibleSignals.length === 0 && visibleChildren.length === 0) return null;

    const isExpanded = searching || expanded.has(node.path);
    const indent = { paddingLeft: `${depth * 14}px` };

    return (
      <div key={node.path || "root"}>
        {node.path && (
          <button
            onClick={() => toggleExpand(node.path)}
            style={indent}
            className="flex w-full items-center gap-1 py-0.5 text-left text-xs font-medium text-gray-500 hover:text-gray-700"
          >
            <span className="inline-block w-3">{isExpanded ? "▾" : "▸"}</span>
            {node.label}
          </button>
        )}
        {isExpanded && (
          <div>
            {visibleSignals.map((sig) => (
              <label
                key={sig.fullName}
                style={{ paddingLeft: `${(depth + 1) * 14}px` }}
                className="flex cursor-pointer items-center gap-2 py-0.5 text-xs text-gray-700 hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={selected.has(sig.fullName)}
                  onChange={() => onToggle(sig.fullName)}
                  className="h-3 w-3"
                />
                <span className="font-mono">{sig.name}</span>
                <span className="text-gray-400">
                  [{sig.width - 1}:0] {sig.type}
                </span>
              </label>
            ))}
            {visibleChildren.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-56 shrink-0 border-r border-gray-100 pr-2">
      <input
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Search signals…"
        className="mb-1 w-full rounded border border-gray-200 px-2 py-1 text-xs focus:border-blue-400 focus:outline-none"
      />
      {types.length > 1 && (
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="mb-2 w-full rounded border border-gray-200 px-1 py-1 text-xs"
        >
          <option value="all">All types</option>
          {types.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      )}
      <div className="max-h-56 overflow-y-auto">{renderNode(tree, 0)}</div>
    </div>
  );
}
