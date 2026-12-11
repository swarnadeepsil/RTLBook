import { useState } from "react";
import type { AutoTestResult } from "../../types/autoTest";
import type { ExecutionStatus } from "../../types/notebook";
import { ValueRepresentationToggle } from "./ValueRepresentationToggle";
import { formatValue, type ValueRepresentation } from "./signalValueUtils";

interface AutoTestPanelProps {
  status?: ExecutionStatus;
  result?: AutoTestResult;
  onRun: (testCount: number, seed: number | null) => void;
}

const PRESET_COUNTS = [3, 5, 10, 100];

/**
 * Controls (test count, seed, Generate & Run) plus the results table,
 * for Auto Random Testing. Values in `result.results` are raw VCD-style
 * bit strings - reuses formatValue/ValueRepresentationToggle from M9
 * unchanged, since that's exactly the shape they were built for.
 */
export function AutoTestPanel({ status, result, onRun }: AutoTestPanelProps) {
  const [testCount, setTestCount] = useState(5);
  const [seedInput, setSeedInput] = useState("");
  const [representation, setRepresentation] = useState<ValueRepresentation>("dec");

  const running = status === "running";

  function handleRun() {
    const seed = seedInput.trim() === "" ? null : Number(seedInput.trim());
    onRun(testCount, Number.isFinite(seed) ? seed : null);
  }

  return (
    <div className="border-t border-gray-100 px-3 py-2">
      <div className="mb-2 flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-[11px] font-medium text-gray-500">Number of tests</label>
          <div className="mt-0.5 flex items-center gap-1">
            <input
              type="number"
              min={1}
              value={testCount}
              onChange={(e) => setTestCount(Math.max(1, Number(e.target.value) || 1))}
              className="w-20 rounded border border-gray-200 px-2 py-1 text-xs"
            />
            {PRESET_COUNTS.map((n) => (
              <button
                key={n}
                onClick={() => setTestCount(n)}
                className="rounded border border-gray-200 px-1.5 py-1 text-[11px] text-gray-500 hover:bg-gray-50"
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-gray-500">Random seed (optional)</label>
          <input
            value={seedInput}
            onChange={(e) => setSeedInput(e.target.value)}
            placeholder="random"
            className="mt-0.5 w-28 rounded border border-gray-200 px-2 py-1 text-xs"
          />
        </div>
        <button
          onClick={handleRun}
          disabled={running}
          className="rounded bg-purple-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-purple-700 disabled:opacity-50"
        >
          {running ? "Running…" : "Generate & Run"}
        </button>
      </div>

      {status === "running" && <p className="text-xs text-gray-400">Generating testbench and simulating…</p>}

      {result && (
        <div>
          <div className="mb-2 rounded border border-gray-100 bg-gray-50 p-2 text-xs">
            <p className="mb-1 font-semibold text-gray-600">Automatic Test</p>
            <p className="text-gray-500">Tests requested: {result.testsRequested}</p>
            <p className="text-gray-500">Tests executed: {result.testsExecuted}</p>
            <p className="text-gray-500">Seed: {result.seed ?? "—"}</p>
            <p className={result.status === "success" ? "text-green-700" : "text-red-700"}>
              Status: {result.status === "success" ? "SUCCESS" : "ERROR"}
            </p>
          </div>

          {result.status === "error" && (
            <p className="mb-2 rounded border border-red-100 bg-red-50 px-2 py-1.5 text-xs text-red-700">
              {result.errorMessage}
            </p>
          )}

          {result.status === "success" && result.results.length > 0 && (
            <div>
              <div className="mb-1 flex justify-end">
                <ValueRepresentationToggle value={representation} onChange={setRepresentation} />
              </div>
              <div className="max-h-72 overflow-auto rounded border border-gray-100">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-gray-50">
                    <tr>
                      <th className="border-b border-gray-200 px-2 py-1 text-left font-semibold text-gray-500">
                        Test
                      </th>
                      {result.ports.map((p) => (
                        <th
                          key={p.name}
                          className="border-b border-gray-200 px-2 py-1 text-left font-mono font-semibold text-gray-600"
                        >
                          {p.name}
                          <span className="ml-1 font-sans font-normal text-gray-400">({p.direction})</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.results.map((row) => (
                      <tr key={row.test}>
                        <td className="border-b border-gray-100 px-2 py-1 font-mono text-gray-500">
                          {row.test}
                        </td>
                        {result.ports.map((p) => (
                          <td key={p.name} className="border-b border-gray-100 px-2 py-1 font-mono">
                            {formatValue(row.values[p.name] ?? "x", p.width, representation)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
