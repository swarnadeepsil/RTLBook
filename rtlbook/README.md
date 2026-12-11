# RTLBook

RTLBook is a Jupyter Notebook-style interactive development environment for
Verilog/SystemVerilog RTL design and verification: write RTL and testbenches
side-by-side, compile and simulate with real Icarus Verilog, inspect signal
values and waveforms, reuse modules across cells, and generate automatic
random tests — all inside a single notebook interface running locally on
your machine.

Development stopped intentionally after Milestone 12 to perform a full
integration/quality/security/packaging pass (see "Audit & hardening pass"
near the end of this file) rather than add further features. What's
described below is the actual, verified state of the project.

## What's implemented

- Jupyter-style notebook UI: Markdown cells and HDL cells
- Every HDL cell: **Design/RTL** (left) + **Testbench** (right), each a
  Monaco editor with real Verilog/SystemVerilog syntax highlighting
- Independent, per-cell execution (compile, simulate, or Auto Random Test —
  never sequential/sharing state between cells)
- Real Icarus Verilog compilation and simulation (no mocked results, ever)
- VCD generation, parsing, a Signal Values table, and a browser-native
  (canvas-based) interactive waveform viewer — bin/hex/dec display,
  hierarchy, search/filter, cursor sync between the table and the waveform
- Notebook-wide module reuse: a module defined in one cell is automatically
  available to any other cell that instantiates it, with duplicate/missing
  module detection and per-cell source-mapped compile errors
- Automatic Random Testing: point it at a combinational Design with no
  testbench, and it detects the ports, generates random (optionally
  seeded/reproducible) input vectors, builds a temporary testbench, and
  runs a *real* simulation — never Python-computed results
- Full notebook persistence (save/save-as/rename/load/export/import),
  autosave, a notebook explorer, dark/light theme, keyboard shortcuts,
  drag-and-drop cell reordering, and a status bar
- 17 verified example notebooks, from a single AND gate to a UART and a
  small APB peripheral

## Architecture overview

```
Browser (React + TS + Vite + Monaco + Zustand + Tailwind)
        │  HTTP (JSON)
        ▼
FastAPI backend (Python)
  ├── NotebookManager        - persistence (.rtlbook files on disk)
  ├── CompilationService     - iverilog, single- and multi-source
  ├── SimulationService      - vvp, waveform capture
  ├── module_index           - discovery + dependency resolution
  ├── AutoTestService        - port parsing, random vectors, testbench gen
  └── VcdParser               - VCD → structured JSON (never raw VCD to the UI)
        │  subprocess (argv list, never a shell string)
        ▼
  iverilog / vvp
```

Every backend service above is unit- and integration-tested against the
**real** Icarus Verilog toolchain, not mocks — see `backend/tests/`.

## Prerequisites

| Requirement | Version | Notes |
|---|---|---|
| Node.js | 18+ | for the frontend |
| Python | 3.11+ | for the backend |
| Icarus Verilog (`iverilog`, `vvp`) | any recent | for real compilation/simulation |

### Installing Icarus Verilog

- **Debian/Ubuntu (Linux):** `sudo apt-get install iverilog`
- **macOS (Homebrew):** `brew install icarus-verilog`
- **Windows:** download the installer from the
  [Icarus Verilog for Windows](https://bleyer.org/icarus/) page (the
  official Windows builds), or install via
  [Chocolatey](https://community.chocolatey.org/): `choco install iverilog`.
  Make sure the install directory (containing `iverilog.exe`/`vvp.exe`) is
  on your `PATH`, or set `RTLBOOK_IVERILOG_PATH`/`RTLBOOK_VVP_PATH` (see
  below) to the full `.exe` paths instead.

Without it installed, `/api/compile`/`/api/simulate` return a clear
"executable not found" error instead of crashing — the rest of the app
(notebook editing, persistence) still works.

**The simulator path is never hardcoded** — `CompilationService`/
`SimulationService` always read `settings.iverilog_path`/`vvp_path`
(defaults `"iverilog"`/`"vvp"`, resolved via `PATH` the same way on every
OS since subprocess calls use an argv list, never a shell string). Override
with environment variables if the binaries aren't on `PATH`:

```
# Unix-like
export RTLBOOK_IVERILOG_PATH=/opt/iverilog/bin/iverilog
export RTLBOOK_VVP_PATH=/opt/iverilog/bin/vvp

# Windows (PowerShell)
$env:RTLBOOK_IVERILOG_PATH = "C:\iverilog\bin\iverilog.exe"
$env:RTLBOOK_VVP_PATH = "C:\iverilog\bin\vvp.exe"
```

## Stack

**Frontend:** React + TypeScript + Vite + Monaco Editor + Tailwind CSS + Zustand
**Backend:** Python 3.11+ + FastAPI
**HDL tools:** Icarus Verilog, VVP

## Project structure

```
rtlbook/
├── frontend/     React + TS + Vite app (src/{components,state,types,api})
├── backend/      FastAPI app (app/{routers,services,models}, tests/)
├── examples/     17 verified .rtlbook example notebooks + index
├── docs/         architecture/roadmap notes
└── scripts/      (reserved for dev helper scripts; currently empty)
```

This intentionally keeps the existing `state`/`api` naming (Zustand stores,
fetch wrappers) rather than renaming to generic `stores`/`services` labels -
it's already a clear, consistent split by responsibility, and renaming
working, well-organized code purely for naming-convention's sake wasn't
judged worth the churn during the audit pass.

## Setup

### 1. Backend

**Unix-like (Linux/macOS):**
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

**Windows (PowerShell):**
```powershell
cd backend
python -m venv venv
venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

For running tests, also install dev dependencies (same command on every
platform once the venv is activated): `pip install -r requirements-dev.txt`

### 2. Frontend (identical on every platform)

```bash
cd frontend
npm install
```

## Running locally

You need both servers running at the same time, in two terminals.

**Terminal 1 — backend** (from `backend/`, with venv activated):

```bash
uvicorn app.main:app --reload --port 8000
```

Backend will be available at `http://localhost:8000`. Health check:
`http://localhost:8000/api/health` → `{"status": "ok"}`.

**Terminal 2 — frontend** (from `frontend/`):

```bash
npm run dev
```

Frontend will be available at `http://localhost:5173`. The Vite dev server
proxies any `/api/*` request to `http://localhost:8000`, so the frontend
never needs to know the backend's host/port directly.

Open `http://localhost:5173` in a browser — you should see the RTLBook
notebook UI, pre-seeded with one markdown cell and one RTL+testbench pair.
A small "Backend: connected" indicator sits in the footer, confirming the
full stack is wired up correctly.

### What works right now (M2-M11)

- Add cells via **+ New Cell**: Markdown, or a linked RTL + Testbench pair
  (rendered side-by-side, matching the target compile/simulate flow where
  design and testbench are always run together).
- Edit RTL/testbench content in a Monaco editor with real Verilog/SystemVerilog
  highlighting and folding (M3); edit markdown as plain text and click
  **Run** to render it (this rendering is real — the notebook's own small
  markdown renderer).
- **Run** on an RTL+testbench pair sends both to the real backend
  (`POST /api/compile`, Icarus Verilog) and shows the actual result — a
  green "✓ Compilation successful" banner, or a red "✗ Compilation failed"
  banner with the parsed error list. There is no mock/placeholder path
  left for this anymore.
- Clicking a compiler error jumps the matching editor (Design or
  Testbench, whichever the error came from) to that line.
- Duplicate execution is prevented: clicking Run (or Ctrl+Enter) while a
  pair is already compiling is a no-op until that request finishes.
- **Run All**, delete, and move up/down (cell- or pair-level) all work.
- **Save** actually persists the notebook to the backend (Milestone 4).

### Known limitations / notes for later milestones

- Monaco is self-hosted (via the `monaco-editor` package, not a CDN) so the
  editor works on offline/restricted networks — relevant for lab
  environments. This does mean the frontend production bundle is large
  (~4 MB uncompressed, ~1 MB gzipped) since all of Monaco's built-in
  languages ship by default; trimming that to only the languages actually
  needed is a reasonable cleanup for a later milestone but was left alone
  for M2 to avoid scope creep.
- Verilog/SystemVerilog now have real syntax highlighting, bracket
  matching, and folding (module/endmodule, begin/end, case/endcase, etc.)
  via a custom Monaco language definition — see
  `frontend/src/components/editor/verilogLanguage.ts`. It's a hand-written
  Monarch tokenizer covering common Verilog/SystemVerilog keywords, not a
  full grammar, so obscure constructs may not highlight perfectly.
- No dedicated web worker is wired up for Monaco (it falls back to running
  on the main thread). This is still fine — folding/highlighting above
  run as a language service but don't require a worker; only things like
  TS/JSON validation would.
- Editors are resizable via a native CSS drag handle (bottom-right
  corner) rather than a custom drag library.
- Ctrl+Enter (Cmd+Enter on Mac) inside either the Design or Testbench
  editor runs the pair, matching the eventual real compile/simulate flow
  where the two are never run independently.

## The .rtlbook notebook format (Milestone 4)

A notebook is plain JSON, versioned from the start:

```json
{
  "version": "1.0",
  "metadata": {
    "id": "56092923957545ea9e484d9db3e91041",
    "name": "4-bit ALU",
    "createdAt": "2026-09-06T19:54:44.256719+00:00",
    "updatedAt": "2026-09-06T19:54:44.288520+00:00"
  },
  "cells": [
    {
      "id": "md1",
      "type": "markdown",
      "content": "# 4-bit ALU",
      "metadata": {},
      "executionState": { "status": "idle" }
    },
    {
      "id": "rtl1",
      "type": "rtl",
      "language": "verilog",
      "content": "module alu(...);\n...\nendmodule",
      "metadata": { "linkedCellId": "tb1" },
      "executionState": { "status": "idle" }
    },
    {
      "id": "tb1",
      "type": "testbench",
      "language": "verilog",
      "content": "module tb;\n...\nendmodule",
      "metadata": { "linkedCellId": "rtl1" },
      "executionState": { "status": "idle" }
    }
  ]
}
```

Notes on the design:

- **Flat cell list, no composite "pair" type.** An RTL cell and its
  testbench are linked via `metadata.linkedCellId` on each side
  (reciprocally — the backend rejects a one-directional link). This keeps
  the schema simple to extend later (an assertion cell or a Python
  analysis cell is just a new `type` value) rather than needing a special
  case for every kind of grouping.
- **No simulation artifacts.** `executionState` only ever holds
  `{"status": "idle"}` — no stdout, no VCD, no signal data, and no mock
  results either. Real run state starts existing in M5-M7 and will be
  addressed by its own `simulation_id`, never embedded here. This is also
  why a freshly loaded/imported notebook always shows cells as idle even
  if you'd run them (with mock results) before saving.
- **Backend storage**: each notebook is one `{id}.rtlbook` file under
  `backend/data/notebooks/` (gitignored). `id` and `createdAt` are
  server-assigned and preserved across saves; only `name`, `cells`, and
  `updatedAt` change on a save.
- **Schema validation** happens in `backend/app/models/notebook.py`:
  unsupported `version`, duplicate cell ids, or non-reciprocal
  `linkedCellId` pairs are all rejected (422) before anything is written
  to disk.

### Persistence features

- **New** — resets to an empty, unsaved notebook.
- **Save** — explicit save via the File menu; also happens automatically
  (**autosave**, debounced ~1.2s after the last edit) so you don't lose
  work by forgetting to click it.
- **Load…** — picks from notebooks already saved on this backend, most
  recently edited first.
- **Export .rtlbook** — downloads the current notebook as a `.rtlbook`
  JSON file via the browser, independent of the backend.
- **Import .rtlbook…** — reads a `.rtlbook` file, validates its shape
  client-side for a fast/friendly error message, then persists it as a
  new notebook on the backend (it does not reuse the file's own `id`,
  since that could collide with something already on this backend).
- On startup, the app resumes whichever notebook was most recently
  edited on the backend, or seeds a fresh starter notebook if none exist
  yet (which autosave then persists).

## Verilog compilation (Milestone 5)

`POST /api/compile` takes `{"rtl": "...", "testbench": "..."}` and runs
Icarus Verilog against them in an isolated, auto-deleted temp workspace
(`design.v` + `testbench.v`), returning:

```json
{
  "success": true,
  "stdout": "",
  "stderr": "",
  "errors": []
}
```

or, on failure:

```json
{
  "success": false,
  "stdout": "",
  "stderr": "design.v:1: syntax error\nI give up.\n",
  "errors": [
    { "file": "design.v", "line": 1, "column": null, "message": "syntax error" }
  ]
}
```

Notes:

- `errors` is a structured extraction of `file:line: message` lines from
  stderr; the full raw `stdout`/`stderr` are always included too, so
  nothing is lost even for diagnostics the parser doesn't recognize
  (elaboration summaries, "I give up.", etc.).
- **`column` is always `null`.** Icarus Verilog doesn't report column
  numbers in its diagnostics - we report that honestly rather than
  guessing one.
- Compiled with `-g2012` (enables SystemVerilog-2012 constructs) by
  default.
- The `iverilog` path and compile timeout are configurable via
  `RTLBOOK_IVERILOG_PATH` and `RTLBOOK_COMPILE_TIMEOUT_SECONDS`.
- Compilation only - `/api/compile` does not run a simulation or produce
  a waveform. That's Milestones 6-7.

### ⚠️ `design` is a reserved word in Icarus Verilog

Icarus Verilog treats `design` as a keyword (SystemVerilog library/config
syntax) and will reject `module design(...)` with a bare `syntax error`
that gives no hint why. This is *not* an RTLBook bug - it's true of any
`.v`/`.sv` file compiled with this toolchain. The M2 seed template's
default module is named `dut` for exactly this reason; keep that in mind
if you rename it back.

## Wiring the Run button to compilation (Milestone 6)

Clicking **Run** on an RTL+testbench pair (or Ctrl+Enter/Cmd+Enter inside
either editor) now does the real thing: `POST /api/compile` with both
cells' current content, then renders the result in a compilation output
panel below the editors.

- **Success** → green "✓ Compilation successful" banner.
- **Failure** → red "✗ Compilation failed" banner, plus each parsed
  error as its own clickable row (`file:line — message`). Clicking a row
  jumps the corresponding editor (Design or Testbench - whichever the
  error's `file` matches) to that line via Monaco's `revealLineInCenter`.
  This is intentionally basic for M6 (no persistent gutter markers/squiggly
  underlines yet) - full inline diagnostics are a natural follow-up but
  weren't asked for at this milestone.
- Raw compiler stdout/stderr is always available too, in a collapsed
  `<details>` block (auto-expanded when there's a failure but no parsed
  errors, so nothing is silently hidden).
- **Duplicate-execution guard**: if a pair is already compiling, another
  Run/Ctrl+Enter on it is a no-op until the in-flight request resolves
  (checked in the store, not just via a disabled button, so it holds
  even under fast repeated triggers).
- A network/backend-unreachable error is shown the same way a compile
  failure is (red banner, message in the output panel) rather than
  crashing or hanging on "Compiling…" forever.

Not in scope for this milestone (still ahead): no simulation run, no
waveform, no signal values - `/api/compile` only compiles. That starts
at M7.

## RTL simulation (Milestone 7)

`POST /api/simulate` runs the full pipeline: compile (reusing
`CompilationService`, but into a workspace that persists instead of
compile's auto-deleted temp dir) → if that succeeds, run `vvp` on the
compiled binary → detect whether a waveform was produced → return:

```json
{
  "simulationId": "d72b68c79b65416a8bf0e6a2083cf640",
  "compilationStatus": "success",
  "simulationStatus": "completed",
  "stdout": "VCD info: dumpfile w.vcd opened for output.\ntestbench.v:1: $finish called at 20 (1s)\n",
  "stderr": "",
  "waveformAvailable": true,
  "compileErrors": []
}
```

Notes:

- **`compilationStatus`**: `"success"` or `"failed"`.
- **`simulationStatus`**: `"completed"` (vvp ran and exited 0),
  `"failed"` (vvp ran but exited non-zero — e.g. `$fatal`),
  `"timeout"` (killed after `RTLBOOK_SIMULATE_TIMEOUT_SECONDS`, default
  30s — **an infinite/hung simulation can never outlive this and hang
  the server**, verified with an actual `forever #1;` testbench in
  tests), or `"not_run"` (compilation failed, so simulation was never
  attempted — `stdout`/`stderr`/`compileErrors` reflect the compile
  failure in that case, same as `/api/compile`'s response would).
- **Waveform generation is up to the testbench, not RTLBook**: Verilog
  produces a VCD only if the testbench itself calls `$dumpfile(...)` /
  `$dumpvars(...)` — there's no simulator flag that forces one. RTLBook
  doesn't inject dump calls automatically (that would risk dumping the
  wrong scope, or duplicate calls if the testbench already has its own).
  After running vvp, the backend looks for whatever `*.vcd` file(s)
  actually appeared and renames the first one to a canonical
  `waveform.vcd` inside that simulation's workspace — so it doesn't
  matter what filename the testbench itself chose. If the testbench
  never dumps, `waveformAvailable` is honestly `false`.
- **Persistent workspace, unlike `/api/compile`**: each simulation gets
  `backend/data/simulations/{simulationId}/` (design.v, testbench.v,
  sim.out, waveform.vcd, all gitignored) that is *not* deleted after the
  response — a later milestone's waveform/signal-retrieval endpoints
  will need it to still be there.
- `vvp` path and simulate timeout are configurable via
  `RTLBOOK_VVP_PATH` and `RTLBOOK_SIMULATE_TIMEOUT_SECONDS`, same
  pattern as compile's settings.

Not in scope for this milestone: no VCD parsing, no signal table, no
waveform viewer, and the frontend Run button still only calls
`/api/compile` (not `/api/simulate` yet) — that wiring is a later
milestone, same as M8-M10's parsing/UI work.

## VCD parsing (Milestone 8)

`GET /api/simulation/{simulationId}/signals` parses that simulation's
`waveform.vcd` (written by M7) and returns structured JSON — never the
raw VCD file:

```json
{
  "timescale": "1s",
  "signals": [
    {
      "id": "!",
      "name": "q",
      "fullName": "testbench.q",
      "width": 4,
      "type": "wire",
      "hierarchy": ["testbench"],
      "transitions": [
        { "time": 0, "value": "x" },
        { "time": 5, "value": "101" },
        { "time": 15, "value": "1001" }
      ]
    }
  ]
}
```

Notes:

- **`value` is the raw VCD string** — `"0"`/`"1"`/`"x"`/`"z"` for scalars,
  an unpadded binary string (e.g. `"101"` for a 4-bit signal currently
  holding 5) for vectors. No hex/decimal conversion or zero-padding
  happens here — that's a display concern for whichever milestone builds
  the signal table (M9), not something to bake into the parser.
- **Aliasing**: a net wired straight through a port (very common — e.g.
  a testbench's `clk` feeding a submodule's `clk` input with no logic in
  between) gets **one shared VCD identifier** for both declarations.
  `testbench.clk` and `testbench.u_dut.clk` show up as two separate
  entries in `signals` (each with its own `hierarchy`/`fullName`) but
  literally share the same transition history — confirmed against a real
  generated VCD, not assumed.
- **Modular for future FST support**: `VcdParser` implements a small
  `WaveformParser` abstract base (`app/services/waveform_parser_base.py`)
  with one method, `parse(path) -> ParsedWaveform`. A future `FstParser`
  would implement the same interface — nothing that consumes a parser
  needs to change. No dispatcher/registry exists yet since only one
  format is implemented; that's a natural addition once FST is real,
  not before.
- **404, not a crash, for the two "no data yet" cases**: unknown
  `simulationId` and "this simulation ran but produced no waveform" (compilation
  failed, or the testbench never called `$dumpvars`) are both reported
  as 404 with a distinguishing message, not a 500.

Not in scope for this milestone: no signal table UI, no waveform viewer,
and the frontend still doesn't call `/api/simulate` or this endpoint at
all yet — M9/M10 build the UI that consumes this.

## Signal Values panel (Milestone 9)

**Run now actually simulates, not just compiles.** Clicking Run (or
Ctrl+Enter) on an RTL+testbench pair calls `POST /api/simulate` instead
of `/api/compile` directly (the former's first step *is* compilation, so
nothing is lost — the same compile success/failure banner and clickable
error rows from M6 still work, just adapted from `SimulateResult`
instead of `CompileResult`). If simulation succeeds and produces a
waveform, the frontend then calls
`GET /api/simulation/{id}/signals` and renders a Signal Values panel
below the compilation output.

The panel has two parts, side by side:

- **A hierarchical signal browser** (`SignalTree`) — checkboxes to
  select which signals appear as table columns, a search box (matches
  against each signal's full hierarchical name), a type filter dropdown
  (only shown when a waveform actually has more than one distinct
  `$var` type), and expand/collapse per scope. Selection is keyed by
  `fullName`, not the VCD `id` — necessary because a net wired straight
  through a port (e.g. `clk`) shares one VCD id across every
  hierarchical level it appears at (confirmed against real output in
  M8), so keying by `id` would make selecting `testbench.clk` also
  select `testbench.u_dut.clk`. By default, only the shallowest-depth
  signals are pre-selected (typically the testbench's own top-level
  signals), so the panel doesn't open onto a wall of aliased duplicates
  from nested scopes.
- **A values table** (`ValueTable`) — `Time | Signal1 | Signal2 | ...`,
  one row per distinct transition time across the *selected* signals
  (not every signal in the waveform — adding an unselected signal
  doesn't add rows for times only it changed at). Clicking a row sets
  that cell's `selectedTime`. Capped at 500 rows with a "showing X of Y"
  note for pathologically long simulations, rather than rendering an
  unbounded table.

**Binary/hex/decimal** are a single toggle (`ValueRepresentationToggle`)
affecting the whole table, implemented in `signalValueUtils.ts`:

- Binary always shows the full width, zero-padded (VCD itself omits
  leading zeros).
- Hex is computed per nibble — a nibble containing any `x`/`z` bit shows
  as `x`/`z` for that hex digit rather than a wrong/guessed number, so
  e.g. an 8-bit bus half-driven can show something like `xf` rather
  than silently producing a misleading full value.
- Decimal is unsigned only, and shows `—` (not a fabricated number) if
  the value contains any `x`/`z` bit at all — there's no well-defined
  decimal value for a partially-unknown bus.

**"Synchronize selected time with waveform cursor"**: `selectedTime` is
stored per-cell in the notebook store (not globally — two different
RTL+testbench pairs have independent timelines), specifically so a
future M10 waveform viewer can read and write the exact same field for
the same cell and the two views (table and waveform) automatically stay
in sync without new wiring at that point.

Explicitly not built yet, per your instructions: no waveform viewer
(M10) — this is a table only.

## Waveform viewer (Milestone 10)

A browser-native waveform viewer — no third-party waveform library —
renders below the Signal Values table when a run has a waveform.

**Architecture, kept in three explicitly separate pieces:**

- **Data model** — unchanged from M8: `ParsedWaveform`/`ParsedSignal`/
  `Transition` (`types/waveform.ts`). The viewer adds no new persisted
  data shape.
- **Rendering** (`components/waveform/waveformRenderer.ts`) — a pure
  module with zero React/DOM-event knowledge: `drawWaveforms(ctx, opts)`
  draws a given set of signals at a given zoom level into a 2D canvas
  context. Scalar signals draw as a stepped high/low line; multi-bit
  signals draw as the standard hexagonal "bus lane" shape with a
  formatted value label centered in each segment (reusing M9's
  `formatValue` — bin/hex/dec all work here too), skipping the label
  entirely if a segment is too narrow to fit it rather than overlapping
  text. Unknown (`x`) and high-impedance (`z`) spans are drawn as a
  distinct translucent band so they're never visually confused with a
  real `0`/`1`. Iterates each signal's `transitions` array directly
  (never scans per-pixel), which is what keeps a redraw's cost
  proportional to transition count rather than canvas width/zoom level —
  this is *why* thousands of transitions don't freeze the browser, not
  just an incidental property.
- **Interaction** (`components/waveform/WaveformViewer.tsx`) — owns all
  zoom/pan/selection/click state and calls the renderer; the renderer
  itself is stateless per call.

**Canvas, not SVG or WebGL**: drawing here is a flat, non-interactive
sequence of line/rect/text calls with nothing that needs to be queried
or restyled after the fact (which is where SVG's retained DOM earns its
keep) — canvas avoids per-element overhead entirely at a scale where
that overhead would actually matter. WebGL would be the right call if
this needed to comfortably render tens of thousands of signals at once;
it isn't at that scale, so it isn't used.

**Requirement-by-requirement:**

- **Signal names on the left** — a plain HTML column outside the canvas
  (so text rendering/truncation/tooltips are just normal DOM, not
  hand-drawn), kept row-aligned with the canvas by sharing the exact
  same `ROW_HEIGHT` constant.
- **Time axis at top** — drawn inside the canvas itself, with a "nice"
  1/2/5×10ⁿ tick-interval algorithm (`niceTickInterval`, pure and
  exported) so tick labels stay readable at any zoom instead of
  clustering illegibly or thinning out to nothing.
- **Zoom in/out** — explicit +/−/Fit buttons, plus Ctrl/Cmd+scroll-wheel
  over the canvas. Plain wheel/trackpad scroll is deliberately left
  alone so it drives native horizontal scrolling instead (see next
  point) — this mirrors the common map/editor convention rather than
  inventing a new gesture.
- **Horizontal scrolling** — the canvas is sized to the *full*
  zoomed width (duration × pixels-per-unit, capped at 16,000px to stay
  under browser canvas size limits) inside a plain `overflow-x: auto`
  container, so scrolling is the browser's native scrollbar behavior,
  not a hand-rolled one.
- **Cursor** — click anywhere on the canvas to set it; drawn as a
  vertical line at the clicked time, snapped to the nearest integer
  time unit (matching VCD's own integer time granularity).
- **Current simulation time** — shown as text in the panel's toolbar
  (`Cursor: t=…`), alongside the simulation's total duration.
- **Signal selection** — reuses M9's `SignalTree` component as-is (same
  search/filter/expand-collapse/hierarchy behavior), but with its own
  independent selection state from the Signal Values table — see the
  design note below on why that's a deliberate choice, not an oversight.
- **Binary/hex values for buses** — the same `ValueRepresentationToggle`
  from M9, reused directly; multi-bit lanes show the formatted value
  inline.
- **Hierarchical signals** — handled entirely by reusing `SignalTree`;
  nothing new was needed here.
- **Synchronize cursor with Signal Values table** — both components
  receive the *same* `selectedTime`/`onSelectTime` pair from
  `DesignTestbenchCell` (the cell-level `selectedTime` field added in
  M9). Clicking a row in the table or a point on the waveform updates
  the one shared value both read from — no separate sync mechanism
  needed because there's only ever one source of truth per cell.

**Design note — why signal selection is *not* shared between the table
and the waveform**, even though the cursor is: only cursor
synchronization was actually requested. Lifting signal selection into a
shared parent would mean refactoring M9's `SignalValuesPanel`
internals, for a "nice to have" that wasn't asked for, purely to avoid
two independent (and genuinely reusable) instances of the same
`SignalTree` component. Given this project's pattern of not touching
working, tested milestones without a concrete reason, the two panels
each own their selection independently; unifying them later is a
small, contained change if it turns out to be wanted; it doesn't need
to be preemptively built now.

Explicitly not built yet: multi-cell waveform comparison, signal
reordering/dragging, a minimap/overview strip, and any zoom/pan
persistence across a re-run (a fresh simulate resets to "fit whole
simulation" by design, since a new run may have an entirely different
duration).

## Notebook-wide module reuse

A module defined in one cell's Design is now automatically available to
any other cell's Design that instantiates it — no copy-pasting RTL
between cells, and no need to run the defining cell first.

### How running a cell works now

Every cell still runs completely independently (unchanged from M2-M10):
clicking Run on Cell 4 does not require Cell 1 to have been run, or even
to be currently valid — the resolver reads Cell 1's *source*, not any
prior run result. What changed is what "running Cell 4" actually
compiles:

1. Discover which modules Cell 4's Design defines and instantiates.
2. Resolve each instantiated name against every other RTL cell's
   Design, transitively (an instantiated module can itself instantiate
   others — e.g. `top → alu → {adder, mux}`).
3. Compile Cell 4's Design + every resolved dependency's Design + Cell
   4's **own** testbench only, together.
4. Simulate exactly as before (M7-M10 — waveform, signal values, all
   unchanged).

```
POST /api/notebook/simulate
{
  "targetCellId": "cell_top",
  "targetDesign": "module top(...); alu u_alu(...); endmodule",
  "testbench": "module testbench; ... endmodule",
  "otherModules": {
    "cell_adder": "module adder(...); ... endmodule",
    "cell_mux":   "module mux(...); ... endmodule",
    "cell_alu":   "module alu(...); adder u_adder(...); mux u_mux(...); endmodule"
  }
}
```

returns the same shape as `/api/simulate` (`compilationStatus`,
`simulationStatus`, `stdout`, `stderr`, `waveformAvailable`,
`compileErrors`), plus `includedCellIds` — exactly which cells'
Design actually got compiled in, for transparency. For the request
above, `includedCellIds` is `["cell_adder", "cell_alu", "cell_mux",
"cell_top"]`, even though only `cell_top`/`cell_alu` were directly
involved — `adder`/`mux` were pulled in transitively through `alu`.
Running `cell_adder` by itself resolves to `["cell_adder"]` only; it
never pulls in `top`/`alu`/`mux`, since nothing about running `adder`
needs them.

The frontend's Run button (and Ctrl+Enter) now always calls this
endpoint instead of the old `/api/simulate` — it's a strict superset:
a cell with no cross-cell dependencies resolves to just itself and
behaves identically to before. The original `/api/simulate` endpoint
is untouched and still fully functional/tested; the UI just doesn't
call it directly as of this feature.

### Module discovery

`backend/app/services/module_discovery.py` — regex-based, not a real
parser (deliberately: "prefer a robust and simple implementation" was
an explicit instruction, and precise Verilog instantiation detection
genuinely needs a grammar). Handles the idiomatic case cleanly:

```verilog
adder u1 (.a(a), .b(b), .sum(s));
adder #(.WIDTH(4)) u1 (.a(a), .b(b), .sum(s));
adder u1 [3:0] (.a(a), .b(b), .sum(s));
```

Comments are stripped first (preserving line numbers), and both
Verilog/SystemVerilog keywords *and* built-in gate primitives
(`and`, `or`, `nand`, ...) are excluded from ever being mistaken for a
module instantiation. A real bug was caught and fixed during testing:
the first version only matched an instantiation if it was the very
first thing on its line, silently missing e.g.
`module top; adder u1(...); endmodule` written on one line — fixed by
splitting each line on `;` before matching. **Known limitations,
honestly**: a parameter override or instance name spanning multiple
lines won't be detected, and anything requiring real expression
parsing is out of scope by design.

### Duplicate and missing module detection

- **Missing**: if a cell instantiates a module name that isn't defined
  anywhere in the notebook, resolution fails *before* any compilation
  is attempted, with a clear message naming the module, the cell, and
  the line.
- **Duplicate**: if an instantiated name resolves to *more than one*
  defining cell, that's treated as a hard ambiguity error (never
  silently picks one) — but **scoped to what the current run actually
  needs**: two unrelated cells that happen to both define `adder` don't
  block a completely different cell's run that never references
  `adder` at all. This preserves "cells remain independently runnable"
  as a hard guarantee even in a notebook with an unrelated naming
  collision sitting in it.
- The **module browser panel** ("Modules" button in the toolbar) is
  separate from the above and intentionally *not* scoped the same way:
  it lists every module defined anywhere in the notebook and flags
  *every* duplicate, regardless of whether anything currently uses it —
  a proactive, always-on health check, not a run-time gate.

### Testbench isolation

`otherModules` in the request only ever carries **Design** content —
there is no field for another cell's testbench, so it's structurally
impossible (not just policy) to accidentally pull one in. Verified with
a dedicated test: a dependency cell is offered as a candidate, gets
correctly excluded from `includedCellIds` because nothing instantiates
it, and the run still succeeds using only the target's own testbench.

### Source mapping

Each contributing Design is written as `cell_<cellId>.v` (not a merged
blob), so a compiler error's `file:line` maps directly back to a
specific cell without needing to invent a separate source-map format —
the filename *is* the map. The backend resolves this into
`cellId`/`section` on each error entry. The frontend then re-labels
errors belonging to the cell you're actually looking at back to
`design.v`/`testbench.v`, so the existing M6 click-to-navigate-to-line
feature keeps working unchanged for your own cell's errors. **Known
limitation**: clicking an error attributed to a *dependency* cell
currently does nothing (there's no open editor for that other cell to
jump to) — full cross-cell navigation is a natural follow-up, not part
of this feature.

### Compilation architecture (what actually changed)

- `CompilationService.compile_multi_in()` — a new, separate method
  alongside the existing `compile()`/`compile_in()`, which are
  completely untouched. Writes one file per contributing cell plus one
  `testbench.v`, invokes `iverilog` the same safe way (argv list, no
  shell).
- `SimulationService.simulate_multi()` — parallels `simulate()`, reusing
  its private `_run_vvp`/`_collect_waveform` helpers unchanged (once
  compiled, running the binary and finding its waveform doesn't care how
  many source files went into it).
- `app/services/module_index.py` — the resolver itself
  (`resolve_dependencies`, `build_module_browser`).
- `app/routers/notebook_run.py` — `POST /api/notebook/simulate` and
  `POST /api/notebook/modules`, gluing resolution to simulation.
- Nothing about `/api/compile`, `/api/simulate`,
  `/api/simulation/{id}/signals`, the notebook persistence format, or
  VCD parsing changed at all.

### Run All

Unchanged, deliberately. Run All already staggered independent
`runCell` calls rather than firing every testbench simultaneously (see
M2), and since dependency resolution reads live cell *source* rather
than any "has this cell run yet" state, running cells in any order — or
concurrently — was already safe and remains safe with this feature.
There was nothing to fix.

### Known limitations

- Instantiation detection is a heuristic (see Module discovery above),
  not a real parser.
- Duplicate/missing detection only runs at resolution time for names
  the current run actually needs (by design — see above); the module
  browser panel is the always-on, whole-notebook view.
- Clicking a dependency cell's compile error doesn't navigate anywhere
  yet.
- No autocomplete, no graphical module hierarchy visualization, no
  cross-notebook/project/library scope — all explicitly out of scope
  per the feature request.

## Automatic Random Testing

Run a Design without writing a testbench by hand. A **Run Mode** toggle
(Manual Testbench / Auto Random Test) in each RTL+Testbench cell's
header switches which results panel is shown — the Testbench editor
stays fully visible and editable in both modes; nothing is hidden.

```
Run Mode: [ Manual Testbench ] [ Auto Random Test ]

Number of tests: [ 5 ]  3  5  10  100
Random seed (optional): [        ]
[ Generate & Run ]
```

### Pipeline

1. **Port analysis** (`app/services/port_parser.py`) — parses the
   Design's ANSI-style port list: direction, width (from `[MSB:LSB]`,
   never guessed), signed/unsigned. Non-numeric widths (e.g.
   `[WIDTH-1:0]` from an unresolved parameter) are reported as an
   "unsupported port declaration" error rather than silently
   mis-parsed.
2. **Sequential detection** (`app/services/sequential_detector.py`) —
   if the Design contains a clocked `always`/`always_ff` block, *or* any
   input port is named like a clock/reset (`clk`, `rst_n`, ...), Auto
   Random Test is refused with a clear message rather than generating a
   combinational-only testbench that would silently produce meaningless
   results (outputs just sitting at reset value, since nothing ever
   toggles a clock). **Sequential support is architected for but not
   implemented** — this is the honest boundary the feature request
   asked for, not a stopgap.
3. **Random vector generation** (`app/services/random_test_generator.py`)
   — pure Python, `random.Random(seed)`, one shared RNG instance drawn
   from in a fixed (test × port) order for reproducibility. Unsigned
   N-bit → `[0, 2^N-1]`; signed N-bit → `[-2^(N-1), 2^(N-1)-1]`; 1-bit →
   `{0,1}`. **Never computes expected outputs** — only inputs.
4. **Testbench generation** (`app/services/auto_testbench_generator.py`)
   — signal names/widths are always derived from the parsed port list,
   never hardcoded. Captures each test's full port set via `$display`
   with **`%b`** (not `%d`) — full-width binary preserving partial
   `x`/`z` per bit exactly the way a VCD does, which is what lets this
   reuse `signalValueUtils.formatValue` (M9) completely unchanged for
   bin/hex/dec display, `x`/`z` included, never silently coerced to 0.
5. **Compilation + simulation** — reuses `SimulationService.simulate_multi`
   **unchanged** (the same method the module-reuse feature uses), so a
   waveform produced here is an ordinary simulation result as far as the
   rest of RTLBook is concerned — no second waveform system.
6. **Module dependency resolution** — reuses `resolve_dependencies`
   from `module_index.py` **unchanged**: an Auto Random Test on a cell
   that instantiates a module defined in another cell resolves and
   includes that dependency automatically, the same way a manual run
   does. Never includes another cell's testbench (there's no field for
   one, same as `/api/notebook/simulate`).

### Real simulation, not computed results

Verified explicitly, not just asserted: test cases check the ALU/NOT-
gate/adder-dependency results against what the *real simulator*
produced (`int(value, 2)` on the captured binary string), not a
Python re-implementation of the logic. A signed-arithmetic hand-check
(`37 + (-51) = -14`, 9-bit two's complement `498 = 111110010`) was run
against actual `iverilog`/`vvp` output before any test was written, to
confirm the generated testbench's signed-literal handling is correct
Verilog, not assumed.

### API

`POST /api/notebook/auto-test`:

```json
{
  "targetCellId": "cell1",
  "design": "module alu(input [7:0] a, input [7:0] b, input [2:0] opcode, output [7:0] result); ...",
  "testCount": 5,
  "seed": 42,
  "otherModules": {}
}
```

A single response shape (`status: "success" | "error"`) covers every
listed error case (no module found, ambiguous module, unsupported
port, sequential design, compilation failure, simulation failure,
timeout, invalid test count, simulator unavailable) via a clear
`errorMessage` — kept simple rather than inventing a response shape per
error kind. On success: `moduleName`, `ports`, `testsRequested`/
`testsExecuted`, `seed` (always echoed back, even when auto-generated,
so a run is reproducible — "important for debugging"), `simulationId`/
`waveformAvailable` (feeds the existing Signal Values/Waveform panels
unchanged), and `results` (`{test, values: {portName: rawBitString}}`).

`testCount` is bounded by `RTLBOOK_AUTO_TEST_MAX_COUNT` (default 1000)
— "arbitrary positive integer values within a safe configurable limit".

### Known limitations

- Port parsing supports ANSI-style port lists only (the modern,
  overwhelmingly common style) — old-style separate `input`/`output`
  statements after the module header aren't supported.
- Parameterized (non-numeric) port widths can't be resolved without
  parameter elaboration — reported as an error, not guessed.
- Sequential designs are detected and refused, not supported yet
  (architecture is ready to add clock/reset/cycle-count generation
  later, per the feature request, but nothing about that is built).
- If a Design defines more than one module, an explicit module name
  must eventually be selectable in the UI for disambiguation — the
  backend already supports this (`moduleName` request field), but no
  frontend control for it exists yet (single-module Designs, the common
  case, work with no extra input needed).

## IDE-quality UX (Milestone 11)

Backend untouched this milestone (confirmed: all 116 backend tests
still pass without modification) - everything below is frontend-only.
Going through the requested list:

1. **File/notebook explorer** — a persistent, resizable sidebar
   (`NotebookExplorer`, toggle via the ☰ button or Ctrl/Cmd+B),
   replacing the old one-shot Load modal's job with an always-available
   panel. The Load… menu item still works too (kept, not removed).
2. **New notebook** — unchanged (M4).
3. **Open notebook** — click an entry in the explorer, or File → Load…
4. **Save** — unchanged (M4), now also bound to Ctrl/Cmd+S.
5. **Save As** — new: File → Save As… creates a separate new notebook
   (its own backend id) from the current content, and switches to
   editing that copy. The original notebook is untouched.
6. **Rename notebook** — new: File → Rename… (the title field itself
   was always editable/autosaving since M4; this adds an explicit,
   discoverable menu entry for it).
7. **Cell drag-and-drop** — a small grip handle (⠿) above each cell;
   dragging it and dropping on another cell reorders the notebook.
   Deliberately handle-only draggable (not the whole card) so it
   doesn't fight with selecting text inside the Monaco editors or
   clicking buttons. Block-aware like the existing move-up/down buttons
   (M2) — an RTL+testbench pair always moves as one unit, verified
   against the same "two pairs swapping past each other" edge case M2's
   own move buttons were tested against.
8. **Keyboard shortcuts** — Ctrl/Cmd+S (save), Ctrl/Cmd+Shift+Enter (run
   all), Ctrl/Cmd+B (toggle explorer), on top of M3's existing
   Ctrl/Cmd+Enter (run current cell, bound inside each Monaco instance).
9. **Run current cell** — unchanged (M6/M9).
10. **Run all** — unchanged (M2).
11. **Stop simulation** — new, with an honest limitation: clicking Stop
    aborts the frontend's in-flight request (`AbortController`) and
    immediately returns the cell to idle, but **does not guarantee the
    backend's subprocess is killed early** — `CompilationService`/
    `SimulationService` run `iverilog`/`vvp` synchronously inside the
    request handler, and this milestone deliberately did not rearchitect
    that into a cancellable/async pipeline (a large, separately-scoped
    change, and one the existing timeout already makes a correctness
    non-issue — a stopped run just keeps compiling server-side in the
    background until it finishes or times out, discarding its result).
    Said plainly rather than implying full server-side cancellation.
12. **Clear output** — a Clear button on every cell resets its
    status/compile result/waveform/auto-test result back to idle without
    touching its content.
13. **Dark/light theme** — a real toggle (`themeStore`, persisted to
    `localStorage`, Tailwind v4's `dark:` variant rebound to a `.dark`
    class via `@custom-variant dark` in `index.css` rather than only
    following OS preference). **Scoped honestly**: covers the app chrome
    (toolbar, explorer, status bar, cell cards/controls, menus) — not
    exhaustively every sub-panel (the compile-output/signal-values/
    waveform/auto-test panels keep their light-only styling for now, a
    real gap, not a secret one). Monaco's editor theme is intentionally
    unaffected by this toggle and stays dark, the same way most IDEs
    keep a dark code pane available regardless of chrome theme.
14. **Error navigation** — M6's within-cell click-to-jump-to-line is
    unchanged; new this milestone is a notebook-wide complement in the
    status bar ("✗ N errors", clickable, scrolls to and centers the
    first cell with an error).
15. **Status bar** — new persistent bottom bar: backend connectivity
    (relocated from the old footer, not removed), live cell count, error
    count (see above), and save status.
16. **Simulation status** — the status bar shows an aggregate "●
    Simulating (N)" indicator whenever any cell is currently
    running, notebook-wide, alongside each cell's own individual status
    badge (unchanged from M6/M9).
17. **Tooltips** — pass added across Toolbar, FileMenu, NewCellMenu,
    CellControls, the explorer, and the theme toggle; existing tooltips
    from earlier milestones (WaveformViewer's zoom controls, M6/M9's
    editors) were already in place and are untouched.
18. **Resizable panels** — the explorer sidebar is resizable via a
    native CSS `resize: horizontal` handle, the same technique M3's
    `CodeEditor` already uses for vertical resize (kept consistent
    rather than introducing a second resize mechanism).

## Example library (Milestone 12)

17 working `.rtlbook` notebooks in [`examples/`](examples/) — see
[`examples/README.md`](examples/README.md) for the full index and a note
on the self-checking testbench style used throughout. Ranges from a single
AND gate up through a FIFO, a UART transmitter/receiver pair, and a small
APB peripheral.

**Every one was actually compiled and simulated against real
`iverilog`/`vvp`** before being committed — not just written and assumed
correct. Representative trickier outputs (FIFO fill/drain ordering, a
full UART TX→bit-pattern→RX byte round-trip match, APB register
write/read-back) were additionally eyeballed by hand against their
documented expected behavior, not just checked via each testbench's own
self-check. Zero compile errors, zero simulation failures, zero
self-detected `MISMATCH` lines across all 17.

Open one via **File → Import .rtlbook…** and pick a file from `examples/`
— no new backend/UI machinery was added for this; the existing M4 import
flow already does exactly what's needed, so nothing was built that wasn't
actually necessary.

## Testing

Backend:

```bash
cd backend
source venv/bin/activate
python -m pytest tests/ -v
```

Frontend (type-check + production build):

```bash
cd frontend
npx tsc --noEmit
npm run build
```

## Status

See also [`docs/architecture.md`](docs/architecture.md) for design-history
notes on features that were first documented as roadmap items and later
fully implemented (notebook-wide module reuse, Auto Random Testing).

- [x] M1 — Project foundation
- [x] M2 — Notebook UI (mock execution)
- [x] M3 — Monaco Verilog/SystemVerilog editor
- [x] M4 — Notebook data model & persistence
- [x] M5 — Verilog compilation (Icarus Verilog)
- [x] M6 — Wire Run button to backend
- [x] M7 — Simulation (VVP)
- [x] M8 — VCD parsing
- [x] M9 — Signal value table
- [x] M10 — Waveform viewer
- [x] M11 — IDE-quality UX polish
- [x] M12 — Example notebook library
- [x] Notebook-wide module reuse (post-M12 feature)
- [x] Automatic Random Testing (post-M12 feature)
- [x] **Audit & hardening pass** (this document's final section)

## How to use RTLBook

- **Create a notebook**: opens automatically on first run (or File → New).
- **Run a manual testbench**: write RTL on the left, a testbench on the
  right of the same cell (make sure it calls `$dumpfile`/`$dumpvars` if you
  want a waveform), click **Run** (or Ctrl/Cmd+Enter in either editor).
- **Reuse a module across cells**: define it in one cell's Design; any
  other cell that instantiates it by name will automatically pull it in
  when compiled - no copying source between cells. Use the **Modules**
  button in the toolbar to see every module defined in the notebook and
  spot duplicate names.
- **Auto Random Testing**: on an RTL+Testbench cell, switch **Run Mode** to
  **Auto Random Test**, set a test count (and optionally a seed for
  reproducibility), click **Generate & Run**. Only combinational designs
  are supported today - a clocked design is detected and refused with a
  clear message rather than silently producing meaningless results.
- **View waveforms**: after any successful run that produced one, the
  Signal Values table and Waveform viewer appear automatically below the
  output panel. Click a row (or a point on the waveform) to move the
  shared cursor between them.
- **Run the examples**: File → Import .rtlbook… and pick a file from
  `examples/` - see `examples/README.md` for the full index.

## Known limitations

- **Sequential Auto Random Testing isn't implemented** - detected and
  refused, not faked (see the Automatic Random Testing section above).
- **Auto-test port parsing** supports ANSI-style port lists only, and
  can't resolve parameterized (non-numeric) widths.
- **Module discovery/instantiation detection is a regex heuristic**, not a
  real Verilog parser - unusual formatting (multi-line parameter overrides,
  an instantiation that isn't the first statement-fragment on its line)
  may not be detected. See `module_discovery.py`'s docstring.
- **Stop (cancel a run)** aborts the frontend's wait on the request, but
  does not guarantee the backend's `iverilog`/`vvp` subprocess is killed
  early - it's synchronous inside the request handler today. The existing
  timeout still bounds worst-case duration.
- **Dark mode** covers the app chrome, not every output sub-panel
  (compile output / signal values / waveform / auto-test panels keep
  light-only styling for now).
- **Simulation workspaces are not automatically cleaned up**
  (`backend/data/simulations/`) - they're kept intentionally so waveform/
  signal retrieval works after the initial request, but nothing currently
  prunes old ones. For long-lived local use, periodically clearing that
  directory is safe (it only affects historical result retrieval, not
  notebook content).
- Cross-cell error navigation (clicking a *dependency* cell's compile
  error) doesn't jump anywhere yet - only errors in the cell you're
  actively looking at are clickable.

## Security limitations

RTLBook is a **local, single-user development tool**, not designed or
hardened for multi-user or untrusted-input deployment. Specifically:

- **Subprocess execution is safe as far as command construction goes**:
  every `iverilog`/`vvp` invocation uses an argv list with `shell=False`
  (never a shell string built via concatenation), so RTL/testbench source
  content cannot inject additional shell commands. Verified during the
  audit pass with a real path-traversal attempt against cell-id-derived
  filenames (see below) and confirmed fixed.
- **Every subprocess call has a timeout** (`RTLBOOK_COMPILE_TIMEOUT_SECONDS`,
  `RTLBOOK_SIMULATE_TIMEOUT_SECONDS`) and is confirmed (via a real
  `forever #1;` testbench in tests) to actually terminate a hung process
  rather than hang the server indefinitely.
- **Cell ids reaching the filesystem are validated** (alphanumeric/
  underscore/hyphen only) before being used to construct filenames in the
  module-reuse/auto-test compilation path - this was a genuine finding
  during the audit (a crafted cell id could previously reach an unhandled
  500 via a malformed filesystem path) and is now enforced both at the API
  boundary (a clean 422) and defensively at the point of file-write.
- **What RTLBook does NOT protect against**: a testbench is arbitrary
  Verilog, and Icarus Verilog's PLI/system tasks (e.g. `$system()`,
  `$fopen` with an attacker-chosen path) can interact with the host
  filesystem/shell from *inside* a simulation. There is no sandboxing or
  containerization around the `iverilog`/`vvp` process itself. **Do not
  run untrusted Verilog/testbench source through this tool** - it assumes
  you trust whatever you paste into a Design or Testbench cell, the same
  trust boundary as running any Verilog simulator directly on your own
  machine.
- **No authentication, no multi-user isolation**: the backend has no
  concept of users or sessions: anyone who can reach the backend's port
  can read/write any notebook and run arbitrary Verilog. Fine for local,
  single-user use (the only configuration this project targets); not
  fine to expose on a shared network without adding real access control.

## Future roadmap

See [`docs/architecture.md`](docs/architecture.md) for design notes on
ideas that were deliberately **not** built (per an explicit instruction to
stop adding features after M12 and after the module-reuse/auto-test
features): boundary-value/exhaustive/constrained-random test generation,
reference-model-based PASS/FAIL comparison, coverage tracking, sequential
Auto Random Testing, a real Verilog parser for module discovery, and
cross-notebook/project/library module scope.

## Audit & hardening pass

After M12, a full integration/quality/security review was performed
end-to-end against the real application (not just unit tests) before
declaring the project stable. Two genuine, non-trivial bugs and one
security issue were found and fixed - not hypothetical concerns, each was
actually reproduced and then confirmed fixed:

1. **`Run All` ignored the Auto Random Test mode.** It unconditionally
   called the manual-run path for every cell, so a cell switched to Auto
   Random Test mode would have its (irrelevant) Testbench editor run
   instead of an auto-test when triggered via Run All. Fixed by having
   `Run All` check each cell's Run Mode and dispatch to the correct
   action; the status bar's aggregate "Simulating"/error counts had the
   identical blind spot (checking only the manual `status` field, never
   `autoTestStatus`) and were fixed the same way.
2. **A race condition between manual and auto-test runs on the same
   cell.** Ctrl/Cmd+Enter is bound unconditionally in both the Design and
   Testbench editors regardless of the active Run Mode, so it could start
   a manual run while an Auto Random Test was already in flight for that
   same cell (the disabled-Run-button protection only covers mouse
   clicks). Both `runCell` and `runAutoTest`'s duplicate-execution guards
   now check *both* status fields, not just their own.
3. **Path traversal via an unvalidated cell id (security).** The
   module-reuse/auto-test compilation path builds filenames as
   `f"cell_{cell_id}.v"` from client-supplied cell ids with no validation.
   A crafted id (e.g. containing `../`) was confirmed to reach an
   unhandled 500 rather than a clean error - the `"cell_"` prefix
   happened to make full traversal difficult in practice, but relying on
   that as a security boundary was accidental, not intentional. Fixed
   with an explicit allow-list validator (`app/services/cell_id.py`,
   alphanumeric/underscore/hyphen only) enforced both at the Pydantic
   request-model level (clean 422) and defensively inside
   `compile_multi_in` itself. Covered by a dedicated regression test file
   (`tests/test_cell_id_validation.py`).

**Verification performed** (all against the real toolchain/application,
not mocks): the full backend suite (128 tests after the fixes/regression
tests above, up from 116), a fresh clean-room install (`venv`/
`node_modules` deleted and rebuilt from `requirements.txt`/
`package-lock.json` alone) with a full type-check and production build,
and eight scripted end-to-end scenarios run against a live backend
instance with real `iverilog`/`vvp`: a manual-testbench AND gate (output
verified against the truth table via real signal transitions); a 3-cell
module-dependency chain compiled and simulated correctly *without* the
dependency cells ever having been run independently first; three fully
independent cells confirmed to get distinct simulation ids with zero
cross-contamination; Auto Random Testing on a 4-bit adder with every one
of 5 real simulator results checked against `a + b` by hand; seed
reproducibility (identical seed → byte-identical results); signed-value
Auto Random Testing (negative inputs generated and negated correctly by
the real simulator); all five requested error scenarios (syntax error,
missing module, duplicate module, simulation timeout, invalid test count)
confirmed to return clear messages with no crash and no hang; and a
notebook persistence round-trip across an actual backend process restart
(not just in-memory) with markdown, multiple linked RTL/testbench pairs,
and cross-cell reuse all preserved exactly, execution state correctly
reset to idle (no fake persisted results).

No issues were found in: VCD parsing, the waveform viewer's rendering
math, the compilation/simulation subprocess safety pattern (already
consistently argv-list-based with timeouts across all three call sites),
`.gitignore` coverage, or the existing notebook persistence format.
