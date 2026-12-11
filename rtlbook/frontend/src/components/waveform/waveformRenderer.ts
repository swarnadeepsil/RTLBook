import type { ParsedSignal } from "../../types/waveform";
import { formatValue, type ValueRepresentation } from "../output/signalValueUtils";

/**
 * Pure rendering layer for the waveform viewer (M10).
 *
 * Deliberately has no knowledge of React, DOM events, or zoom/pan
 * interaction - it only knows how to draw a given set of signals at a
 * given pixels-per-time-unit scale into a 2D canvas context. This is
 * the "waveform rendering" piece the milestone asks to keep separate
 * from "waveform data model" (types/waveform.ts, unchanged from M8) and
 * "user interaction" (WaveformViewer.tsx, which owns zoom/pan/click
 * state and calls into this module).
 *
 * Canvas over SVG/WebGL: chosen because drawing is a flat sequence of
 * line/rect/text calls per transition (no need for a retained DOM you'd
 * query or restyle later, which is where SVG earns its cost), and it
 * comfortably handles thousands of segments per frame without the
 * per-element overhead SVG would add - see the module note in
 * WaveformViewer.tsx on why iterating `signal.transitions` directly
 * (not scanning per-pixel) keeps this independent of canvas width/zoom.
 */

export const ROW_HEIGHT = 28;
export const AXIS_HEIGHT = 22;

const COLOR_BG = "#0f172a"; // slate-900
const COLOR_ROW_ALT = "rgba(255,255,255,0.03)";
const COLOR_AXIS_BG = "#1e293b"; // slate-800
const COLOR_GRID = "#334155"; // slate-700
const COLOR_AXIS_TEXT = "#94a3b8"; // slate-400
const COLOR_SIGNAL = "#38bdf8"; // sky-400
const COLOR_SIGNAL_FILL = "rgba(56,189,248,0.12)";
const COLOR_UNKNOWN = "#f87171"; // red-400
const COLOR_UNKNOWN_FILL = "rgba(248,113,113,0.25)";
const COLOR_HIGHZ_FILL = "rgba(168,85,247,0.25)"; // purple, for 'z'
const COLOR_CURSOR = "#f59e0b"; // amber-500
const COLOR_LABEL_TEXT = "#e2e8f0";

interface Segment {
  start: number;
  end: number;
  value: string;
}

/** Splits a signal's transition list into [start, end) time spans, each
 * holding one value - the last segment runs to `endTime` since a
 * transition list only records changes, not an explicit end. */
function segmentsFor(signal: ParsedSignal, endTime: number): Segment[] {
  const segments: Segment[] = [];
  for (let i = 0; i < signal.transitions.length; i++) {
    const start = signal.transitions[i].time;
    const end = i + 1 < signal.transitions.length ? signal.transitions[i + 1].time : endTime;
    segments.push({ start, end, value: signal.transitions[i].value });
  }
  return segments;
}

function isUnknownScalar(value: string): boolean {
  return value !== "0" && value !== "1";
}

function isUnknownVector(value: string): boolean {
  return /[^01]/.test(value);
}

/** Picks a "nice" (1/2/5 x 10^n) time interval between axis ticks,
 * targeting roughly `targetPx` between them at the current zoom. Pure
 * and exported so it can be reasoned about/tested independent of canvas. */
export function niceTickInterval(pixelsPerUnit: number, targetPx = 80): number {
  const rawInterval = targetPx / pixelsPerUnit;
  const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(rawInterval, 1e-9))));
  const normalized = rawInterval / magnitude;
  let niceNormalized: number;
  if (normalized < 1.5) niceNormalized = 1;
  else if (normalized < 3.5) niceNormalized = 2;
  else if (normalized < 7.5) niceNormalized = 5;
  else niceNormalized = 10;
  return Math.max(1, Math.round(niceNormalized * magnitude));
}

function drawTimeAxis(ctx: CanvasRenderingContext2D, width: number, pixelsPerUnit: number, endTime: number) {
  ctx.fillStyle = COLOR_AXIS_BG;
  ctx.fillRect(0, 0, width, AXIS_HEIGHT);
  ctx.strokeStyle = COLOR_GRID;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, AXIS_HEIGHT + 0.5);
  ctx.lineTo(width, AXIS_HEIGHT + 0.5);
  ctx.stroke();

  const interval = niceTickInterval(pixelsPerUnit);
  ctx.fillStyle = COLOR_AXIS_TEXT;
  ctx.font = "10px monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  for (let t = 0; t <= endTime; t += interval) {
    const x = t * pixelsPerUnit;
    if (x > width) break;
    ctx.strokeStyle = COLOR_GRID;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, AXIS_HEIGHT - 6);
    ctx.lineTo(x + 0.5, AXIS_HEIGHT);
    ctx.stroke();
    ctx.fillText(String(t), x + 2, AXIS_HEIGHT - 8);
  }
}

function drawScalarRow(
  ctx: CanvasRenderingContext2D,
  signal: ParsedSignal,
  rowY: number,
  pixelsPerUnit: number,
  endTime: number
) {
  const highY = rowY + 5;
  const lowY = rowY + ROW_HEIGHT - 5;
  const midY = rowY + ROW_HEIGHT / 2;
  const segments = segmentsFor(signal, endTime);

  // Unknown/high-Z bands drawn first, as a background the step-line sits on
  segments.forEach((seg) => {
    if (!isUnknownScalar(seg.value)) return;
    const x0 = seg.start * pixelsPerUnit;
    const x1 = Math.max(seg.end * pixelsPerUnit, x0 + 1);
    ctx.fillStyle = seg.value === "z" || seg.value === "Z" ? COLOR_HIGHZ_FILL : COLOR_UNKNOWN_FILL;
    ctx.fillRect(x0, rowY + 3, x1 - x0, ROW_HEIGHT - 6);
  });

  ctx.strokeStyle = COLOR_SIGNAL;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  segments.forEach((seg, i) => {
    const x0 = seg.start * pixelsPerUnit;
    const x1 = seg.end * pixelsPerUnit;
    const y = seg.value === "1" ? highY : seg.value === "0" ? lowY : midY;
    if (i === 0) ctx.moveTo(x0, y);
    else ctx.lineTo(x0, y); // vertical edge from the previous segment's level
    ctx.lineTo(x1, y); // horizontal run for this segment
  });
  ctx.stroke();
}

function drawBusRow(
  ctx: CanvasRenderingContext2D,
  signal: ParsedSignal,
  rowY: number,
  pixelsPerUnit: number,
  endTime: number,
  representation: ValueRepresentation
) {
  const top = rowY + 5;
  const bottom = rowY + ROW_HEIGHT - 5;
  const mid = (top + bottom) / 2;
  const segments = segmentsFor(signal, endTime);
  const crossoverWidth = 4;

  segments.forEach((seg) => {
    const x0 = seg.start * pixelsPerUnit;
    const x1 = Math.max(seg.end * pixelsPerUnit, x0 + 1);
    const unknown = isUnknownVector(seg.value);
    const half = Math.min(crossoverWidth, (x1 - x0) / 2);

    ctx.strokeStyle = unknown ? COLOR_UNKNOWN : COLOR_SIGNAL;
    ctx.fillStyle = unknown ? COLOR_UNKNOWN_FILL : COLOR_SIGNAL_FILL;
    ctx.lineWidth = 1.5;

    // hexagonal "bus lane" shape: flat top/bottom with diagonal crossovers
    // at each edge, the standard convention for a multi-bit value
    ctx.beginPath();
    ctx.moveTo(x0 + half, top);
    ctx.lineTo(x1 - half, top);
    ctx.lineTo(x1, mid);
    ctx.lineTo(x1 - half, bottom);
    ctx.lineTo(x0 + half, bottom);
    ctx.lineTo(x0, mid);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const segmentWidth = x1 - x0;
    if (segmentWidth > 16) {
      const label = formatValue(seg.value, signal.width, representation);
      ctx.font = "10px monospace";
      if (ctx.measureText(label).width <= segmentWidth - 6) {
        ctx.fillStyle = COLOR_LABEL_TEXT;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, (x0 + x1) / 2, mid);
      }
    }
  });
}

export interface DrawWaveformsOptions {
  signals: ParsedSignal[];
  pixelsPerUnit: number;
  endTime: number;
  cursorTime: number | null;
  representation: ValueRepresentation;
  /** Physical-to-CSS pixel ratio; the caller is responsible for sizing
   * the canvas's width/height attributes accordingly (see
   * WaveformViewer.tsx) - this module only needs it to scale drawing
   * commands so they line up with that sizing. */
  devicePixelRatio: number;
}

/** Draws the full waveform view (axis, rows, cursor) into `ctx`. Assumes
 * the caller has already sized the canvas's width/height attributes to
 * `cssWidth * devicePixelRatio` / `cssHeight * devicePixelRatio`. */
export function drawWaveforms(ctx: CanvasRenderingContext2D, opts: DrawWaveformsOptions): void {
  const { signals, pixelsPerUnit, endTime, cursorTime, representation, devicePixelRatio } = opts;
  const cssWidth = ctx.canvas.width / devicePixelRatio;
  const cssHeight = ctx.canvas.height / devicePixelRatio;

  ctx.save();
  ctx.scale(devicePixelRatio, devicePixelRatio);
  ctx.clearRect(0, 0, cssWidth, cssHeight);
  ctx.fillStyle = COLOR_BG;
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  signals.forEach((_, i) => {
    if (i % 2 === 1) {
      ctx.fillStyle = COLOR_ROW_ALT;
      ctx.fillRect(0, AXIS_HEIGHT + i * ROW_HEIGHT, cssWidth, ROW_HEIGHT);
    }
  });

  drawTimeAxis(ctx, cssWidth, pixelsPerUnit, endTime);

  signals.forEach((signal, i) => {
    const rowY = AXIS_HEIGHT + i * ROW_HEIGHT;
    if (signal.width > 1) {
      drawBusRow(ctx, signal, rowY, pixelsPerUnit, endTime, representation);
    } else {
      drawScalarRow(ctx, signal, rowY, pixelsPerUnit, endTime);
    }
  });

  if (cursorTime !== null && cursorTime >= 0 && cursorTime <= endTime) {
    const x = cursorTime * pixelsPerUnit;
    ctx.strokeStyle = COLOR_CURSOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, cssHeight);
    ctx.stroke();
  }

  ctx.restore();
}
