import type { ParsedSignal } from "../../types/waveform";
import { computeTimeline, formatValue, valueAtTime, type ValueRepresentation } from "./signalValueUtils";

const MAX_ROWS = 500;

interface ValueTableProps {
  signals: ParsedSignal[];
  representation: ValueRepresentation;
  selectedTime: number | null;
  onSelectTime: (time: number) => void;
}

/** Time | Signal1 | Signal2 | ... table. Reusable on its own (takes just
 * the signals to show as columns) - the caller decides which signals
 * that is (see SignalValuesPanel, which drives it from the tree
 * selection). */
export function ValueTable({ signals, representation, selectedTime, onSelectTime }: ValueTableProps) {
  if (signals.length === 0) {
    return <p className="p-3 text-xs text-gray-400">Select one or more signals to see their values.</p>;
  }

  const allTimes = computeTimeline(signals);
  const times = allTimes.slice(0, MAX_ROWS);
  const truncated = allTimes.length > MAX_ROWS;

  return (
    <div className="max-h-72 overflow-auto">
      <table className="w-full border-collapse text-xs">
        <thead className="sticky top-0 bg-gray-50">
          <tr>
            <th className="border-b border-gray-200 px-2 py-1 text-left font-semibold text-gray-500">
              Time
            </th>
            {signals.map((sig) => (
              <th
                key={sig.fullName}
                title={sig.fullName}
                className="border-b border-gray-200 px-2 py-1 text-left font-mono font-semibold text-gray-600"
              >
                {sig.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {times.map((t) => (
            <tr
              key={t}
              onClick={() => onSelectTime(t)}
              className={`cursor-pointer hover:bg-blue-50 ${
                t === selectedTime ? "bg-blue-100" : ""
              }`}
            >
              <td className="border-b border-gray-100 px-2 py-1 font-mono text-gray-500">{t}</td>
              {signals.map((sig) => (
                <td key={sig.fullName} className="border-b border-gray-100 px-2 py-1 font-mono">
                  {formatValue(valueAtTime(sig, t), sig.width, representation)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {truncated && (
        <p className="border-t border-gray-100 px-2 py-1 text-[11px] text-gray-400">
          Showing first {MAX_ROWS} of {allTimes.length} time points.
        </p>
      )}
    </div>
  );
}
