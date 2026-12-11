import { useEffect, useMemo, useRef, useState } from "react";
import type { ParsedSignal, ParsedWaveform } from "../../types/waveform";
import { SignalTree } from "../output/SignalTree";
import { ValueRepresentationToggle } from "../output/ValueRepresentationToggle";
import type { ValueRepresentation } from "../output/signalValueUtils";
import { AXIS_HEIGHT, ROW_HEIGHT, drawWaveforms } from "./waveformRenderer";

interface WaveformViewerProps {
  waveform: ParsedWaveform;
  /** Shared with SignalValuesPanel (M9) via the same cell-level state in
   * DesignTestbenchCell - this is what satisfies "synchronize cursor
   * with Signal Values table": both components are handed the same
   * `selectedTime`/`onSelectTime` pair, so setting the cursor here (or
   * clicking a row there) updates the one shared value both read from. */
  selectedTime: number | null;
  onSelectTime: (time: number) => void;
}

const MIN_PX_PER_UNIT = 0.5;
const MAX_PX_PER_UNIT = 200;
const MAX_CANVAS_WIDTH = 16000;
const VIEWPORT_WIDTH = 560;
const LABEL_COLUMN_WIDTH = 120;
const ZOOM_FACTOR = 1.5;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Own copy of the "shallowest hierarchy depth" default-selection rule
 * from SignalValuesPanel (M9) - deliberately not shared/extracted: this
 * viewer has an independent signal selection from the values table (see
 * README's M10 section for why), so keeping the copies visibly separate
 * avoids implying a coupling that doesn't exist. */
function defaultSelection(signals: ParsedSignal[]): Set<string> {
  if (signals.length === 0) return new Set();
  const minDepth = Math.min(...signals.map((s) => s.hierarchy.length));
  return new Set(signals.filter((s) => s.hierarchy.length === minDepth).map((s) => s.fullName));
}

function durationOf(signals: ParsedSignal[]): number {
  let max = 0;
  signals.forEach((s) => s.transitions.forEach((t) => { if (t.time > max) max = t.time; }));
  return max;
}

export function WaveformViewer({ waveform, selectedTime, onSelectTime }: WaveformViewerProps) {
  const [selected, setSelected] = useState<Set<string>>(() => defaultSelection(waveform.signals));
  const [representation, setRepresentation] = useState<ValueRepresentation>("hex");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const duration = useMemo(() => Math.max(durationOf(waveform.signals), 1), [waveform]);
  const [pixelsPerUnit, setPixelsPerUnit] = useState(() =>
    clamp(VIEWPORT_WIDTH / duration, MIN_PX_PER_UNIT, MAX_PX_PER_UNIT)
  );

  const selectedSignals = waveform.signals.filter((s) => selected.has(s.fullName));
  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  const canvasCssWidth = Math.min(duration * pixelsPerUnit, MAX_CANVAS_WIDTH);
  const canvasCssHeight = AXIS_HEIGHT + selectedSignals.length * ROW_HEIGHT;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = Math.max(1, canvasCssWidth * dpr);
    canvas.height = Math.max(1, canvasCssHeight * dpr);
    canvas.style.width = `${canvasCssWidth}px`;
    canvas.style.height = `${canvasCssHeight}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawWaveforms(ctx, {
      signals: selectedSignals,
      pixelsPerUnit,
      endTime: duration,
      cursorTime: selectedTime,
      representation,
      devicePixelRatio: dpr,
    });
    // selectedSignals is a derived array (new reference each render), so
    // listing its contents' identity via `selected`/`waveform` instead
    // avoids redrawing on every unrelated re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, waveform, pixelsPerUnit, duration, selectedTime, representation, dpr, canvasCssWidth, canvasCssHeight]);

  function toggleSignal(fullName: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(fullName)) next.delete(fullName);
      else next.add(fullName);
      return next;
    });
  }

  function zoomIn() {
    setPixelsPerUnit((p) => clamp(p * ZOOM_FACTOR, MIN_PX_PER_UNIT, MAX_PX_PER_UNIT));
  }
  function zoomOut() {
    setPixelsPerUnit((p) => clamp(p / ZOOM_FACTOR, MIN_PX_PER_UNIT, MAX_PX_PER_UNIT));
  }
  function zoomFit() {
    setPixelsPerUnit(clamp(VIEWPORT_WIDTH / duration, MIN_PX_PER_UNIT, MAX_PX_PER_UNIT));
  }

  function handleCanvasClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const time = Math.round(x / pixelsPerUnit);
    onSelectTime(clamp(time, 0, duration));
  }

  // Ctrl/Cmd+wheel zooms (centered conceptually on the gesture, like a
  // map); plain wheel is left alone so trackpad/shift-wheel horizontal
  // scroll still works natively via the container's overflow-x - see
  // the wrapping div below. This mirrors common editor/map conventions
  // rather than inventing a new gesture vocabulary.
  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    if (e.deltaY < 0) zoomIn();
    else zoomOut();
  }

  return (
    <div className="border-t border-gray-100">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Waveform</span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400">
            Cursor: {selectedTime !== null ? `t=${selectedTime}` : "—"} · Duration: 0–{duration}
          </span>
          <ValueRepresentationToggle value={representation} onChange={setRepresentation} />
          <div className="inline-flex rounded border border-gray-200 text-xs">
            <button onClick={zoomOut} className="px-2 py-1 hover:bg-gray-50" title="Zoom out">
              −
            </button>
            <button
              onClick={zoomFit}
              className="border-l border-gray-200 px-2 py-1 hover:bg-gray-50"
              title="Fit whole simulation to view"
            >
              Fit
            </button>
            <button onClick={zoomIn} className="border-l border-gray-200 px-2 py-1 hover:bg-gray-50" title="Zoom in">
              +
            </button>
          </div>
        </div>
      </div>

      <div className="flex gap-2 px-3 pb-3">
        <SignalTree signals={waveform.signals} selected={selected} onToggle={toggleSignal} />
        <div className="min-w-0 flex-1 overflow-hidden rounded border border-gray-100">
          {selectedSignals.length === 0 ? (
            <p className="p-3 text-xs text-gray-400">Select one or more signals to see their waveform.</p>
          ) : (
            <div className="flex">
              <div
                className="shrink-0 border-r border-gray-100 bg-gray-50"
                style={{ width: LABEL_COLUMN_WIDTH }}
              >
                <div style={{ height: AXIS_HEIGHT }} />
                {selectedSignals.map((sig) => (
                  <div
                    key={sig.fullName}
                    title={sig.fullName}
                    style={{ height: ROW_HEIGHT }}
                    className="flex items-center truncate px-2 font-mono text-[11px] text-gray-600"
                  >
                    {sig.name}
                  </div>
                ))}
              </div>
              <div
                className="overflow-x-auto"
                style={{ maxWidth: VIEWPORT_WIDTH }}
                onWheel={handleWheel}
              >
                <canvas ref={canvasRef} onClick={handleCanvasClick} className="block cursor-crosshair" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
