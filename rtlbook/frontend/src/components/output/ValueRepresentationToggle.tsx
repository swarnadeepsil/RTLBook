import type { ValueRepresentation } from "./signalValueUtils";

interface ValueRepresentationToggleProps {
  value: ValueRepresentation;
  onChange: (value: ValueRepresentation) => void;
}

const OPTIONS: { value: ValueRepresentation; label: string }[] = [
  { value: "bin", label: "Bin" },
  { value: "hex", label: "Hex" },
  { value: "dec", label: "Dec" },
];

export function ValueRepresentationToggle({ value, onChange }: ValueRepresentationToggleProps) {
  return (
    <div className="inline-flex rounded border border-gray-200 text-xs">
      {OPTIONS.map((opt, i) => (
        <button
          key={opt.value}
          onClick={() => onChange(opt.value)}
          className={`px-2 py-1 font-medium ${i > 0 ? "border-l border-gray-200" : ""} ${
            value === opt.value ? "bg-gray-800 text-white" : "bg-white text-gray-600 hover:bg-gray-50"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
