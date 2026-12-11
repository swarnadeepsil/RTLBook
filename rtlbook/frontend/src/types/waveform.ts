/**
 * Mirrors backend/app/models/vcd.py exactly (same field names/shape) -
 * the real GET /api/simulation/{id}/signals response, never raw VCD text.
 */
export interface Transition {
  time: number;
  value: string;
}

export interface ParsedSignal {
  id: string;
  name: string;
  fullName: string;
  width: number;
  type: string | null;
  hierarchy: string[];
  transitions: Transition[];
}

export interface ParsedWaveform {
  timescale: string | null;
  signals: ParsedSignal[];
}
