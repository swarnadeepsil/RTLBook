import type { ParsedSignal } from "../../types/waveform";

/**
 * Pure functions supporting the Signal Values panel (M9). Kept separate
 * from any component so they're independently testable and reusable
 * (e.g. a future waveform viewer will want valueAtTime/formatValue too).
 */

export type ValueRepresentation = "bin" | "hex" | "dec";

/** The value a signal held at a given time - the last transition at or
 * before `time`, since VCD only records changes, not every timestep.
 * Transitions are already time-ordered by the parser. */
export function valueAtTime(signal: ParsedSignal, time: number): string {
  let result = "x";
  for (const t of signal.transitions) {
    if (t.time > time) break;
    result = t.value;
  }
  return result;
}

/** Sorted, de-duplicated union of every transition time across the given
 * signals - the row set for the values table. */
export function computeTimeline(signals: ParsedSignal[]): number[] {
  const times = new Set<number>();
  signals.forEach((s) => s.transitions.forEach((t) => times.add(t.time)));
  return Array.from(times).sort((a, b) => a - b);
}

/** Expands VCD's shorthand (a bare "x"/"z" means "every bit is x/z") and
 * left-pads with zeros to the signal's declared width - VCD otherwise
 * omits leading zeros. */
function expandRaw(raw: string, width: number): string {
  if (/^[xX]+$/.test(raw) && raw.length === 1) return "x".repeat(width);
  if (/^[zZ]+$/.test(raw) && raw.length === 1) return "z".repeat(width);
  return raw.length < width ? raw.padStart(width, "0") : raw;
}

/** Formats a raw VCD value string in the requested representation.
 * Never fabricates a numeric value for hex/decimal when the underlying
 * bits are unknown (x) or high-impedance (z) - see the per-nibble
 * handling for hex, and the "—" fallback for decimal. */
export function formatValue(raw: string, width: number, representation: ValueRepresentation): string {
  const bits = expandRaw(raw, width);

  if (representation === "bin") return bits;

  if (representation === "hex") {
    let hex = "";
    for (let end = bits.length; end > 0; end -= 4) {
      const nibble = bits.slice(Math.max(0, end - 4), end).padStart(4, "0");
      if (/[xX]/.test(nibble)) hex = "x" + hex;
      else if (/[zZ]/.test(nibble)) hex = "z" + hex;
      else hex = parseInt(nibble, 2).toString(16) + hex;
    }
    return hex || "0";
  }

  // decimal - only meaningful when every bit is fully defined
  if (/[^01]/.test(bits)) return "—";
  try {
    return BigInt(`0b${bits}`).toString(10);
  } catch {
    return "—";
  }
}

export interface SignalTreeNode {
  /** Full scope path joined by "." - "" for the (unrendered) root. */
  path: string;
  label: string;
  children: SignalTreeNode[];
  /** Signals declared directly in this scope (not in a child scope). */
  signals: ParsedSignal[];
}

/** Groups signals by their `hierarchy` into a scope tree, for the
 * expand/collapse signal browser. Each signal appears exactly once, as
 * a leaf of the scope node matching its `hierarchy` path. */
export function buildSignalTree(signals: ParsedSignal[]): SignalTreeNode {
  const root: SignalTreeNode = { path: "", label: "", children: [], signals: [] };
  const byPath = new Map<string, SignalTreeNode>([["", root]]);

  function getOrCreate(pathParts: string[]): SignalTreeNode {
    const path = pathParts.join(".");
    const existing = byPath.get(path);
    if (existing) return existing;
    const parent = getOrCreate(pathParts.slice(0, -1));
    const node: SignalTreeNode = {
      path,
      label: pathParts[pathParts.length - 1],
      children: [],
      signals: [],
    };
    parent.children.push(node);
    byPath.set(path, node);
    return node;
  }

  signals.forEach((sig) => {
    const scope = sig.hierarchy.length === 0 ? root : getOrCreate(sig.hierarchy);
    scope.signals.push(sig);
  });

  return root;
}
