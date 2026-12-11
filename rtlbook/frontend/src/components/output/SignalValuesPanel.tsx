import { useMemo, useState } from "react";
import type { ParsedWaveform } from "../../types/waveform";
import { SignalTree } from "./SignalTree";
import { ValueTable } from "./ValueTable";
import { ValueRepresentationToggle } from "./ValueRepresentationToggle";
import type { ValueRepresentation } from "./signalValueUtils";

interface SignalValuesPanelProps {
  waveform: ParsedWaveform;
  selectedTime: number | null;
  onSelectTime: (time: number) => void;
}

export function SignalValuesPanel({ waveform, selectedTime, onSelectTime }: SignalValuesPanelProps) {
  const [representation, setRepresentation] = useState<ValueRepresentation>("hex");

  // Default selection: signals at the shallowest hierarchy depth present
  // (typically the testbench's own top-level signals) - avoids opening
  // straight into a wall of aliased duplicates from nested scopes.
  const defaultSelected = useMemo(() => {
    if (waveform.signals.length === 0) return new Set<string>();
    const minDepth = Math.min(...waveform.signals.map((s) => s.hierarchy.length));
    return new Set(
      waveform.signals.filter((s) => s.hierarchy.length === minDepth).map((s) => s.fullName)
    );
  }, [waveform]);

  const [selected, setSelected] = useState<Set<string>>(defaultSelected);

  function toggleSignal(fullName: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(fullName)) next.delete(fullName);
      else next.add(fullName);
      return next;
    });
  }

  // Preserve the order signals were declared in the VCD (not selection
  // order) so columns don't jump around as the user checks/unchecks.
  const selectedSignals = waveform.signals.filter((s) => selected.has(s.fullName));

  return (
    <div className="border-t border-gray-100">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
          Signal Values
        </span>
        <ValueRepresentationToggle value={representation} onChange={setRepresentation} />
      </div>
      <div className="flex gap-2 px-3 pb-3">
        <SignalTree signals={waveform.signals} selected={selected} onToggle={toggleSignal} />
        <div className="min-w-0 flex-1 rounded border border-gray-100">
          <ValueTable
            signals={selectedSignals}
            representation={representation}
            selectedTime={selectedTime}
            onSelectTime={onSelectTime}
          />
        </div>
      </div>
    </div>
  );
}
