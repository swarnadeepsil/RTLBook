# RTLBook — Architecture & Roadmap Notes

This file tracks design decisions and planned-but-not-yet-built features
that don't belong in the milestone-by-milestone README. See the README
for the current implementation status and how to run the project.

## Current architecture

See the README's "Project structure", "The .rtlbook notebook format",
"Verilog compilation", and "RTL simulation"/"VCD parsing" sections for
what's actually implemented (Milestones 1-8 as of this writing). This
file is for what's planned but not yet built.

## Planned features (post-M12 roadmap)

### Auto Random Testing / Testbench-Free Simulation

**Status: implemented.** See the README's "Automatic Random Testing"
section for the real implementation. This entry is kept for historical
design-reasoning record; the open questions below were resolved during
implementation (see the README for how).

**Concept**

Let a user run a quick simulation against an RTL module *without*
writing a testbench cell by hand. RTLBook inspects the module's own
port interface and generates a temporary testbench itself.

**What RTLBook would need to determine from the RTL module interface**

- input ports vs. output ports
- input width (1-bit vs. multi-bit, and the exact bit width)
- signed vs. unsigned
- scalar vs. vector

**Workflow**

1. User provides only an RTL cell (no testbench cell) and a test count
   (e.g. 3, 5, 10, 100).
2. RTLBook parses the module's port list and infers the properties above.
3. RTLBook generates a temporary testbench: random values for each
   input, appropriate to its inferred width/signedness, for the
   requested number of tests.
4. The generated testbench is compiled and actually simulated (real
   Icarus Verilog run, same pipeline as the normal compile/simulate
   flow) — never a fabricated/computed result.
5. Captured input/output values are shown in a dedicated Output/Test
   Results cell, e.g.:

   | Test | a  | b  | result |
   |------|----|----|--------|
   | 1    | 3  | 7  | 10     |
   | 2    | 12 | 5  | 17     |
   | 3    | 15 | 15 | 30     |

**Hard constraints (carried over verbatim from the feature request,
consistent with this project's "never fake a result" principle already
applied elsewhere — see M2's mock-result labeling and M14's planned
assertion semantics)**

- Results must come from an actual RTL simulation — never computed or
  guessed.
- Do **not** auto-calculate an expected/reference output unless the
  user has explicitly supplied a reference model. Without one, the
  Output/Test Results table shows only what the simulation actually
  produced (inputs + observed outputs) — no PASS/FAIL column, since
  there's nothing to compare against yet.
- Must support both unsigned and signed inputs.
- Must support both 1-bit and multi-bit inputs.
- Combinational and sequential designs need separate handling:
  - combinational: apply inputs, let them settle, sample outputs
  - sequential: needs automatically generated clock/reset handling
    (toggling a clock, holding/pulsing reset appropriately) where the
    module's ports make that inferable
- Kept as a separate workflow/cell type from the normal user-written
  RTL + Testbench pair (M2) — this does not replace or change that flow.

**Future extensions (beyond the initial version described above)**

- boundary-value testing (min/max/edge values per width, not just
  uniform random)
- exhaustive testing for small input spaces (e.g. fully enumerate a
  4-bit input instead of sampling)
- random seed control (for reproducible test runs)
- constrained random testing (user-specified value ranges/constraints
  per input)
- reference model support, with automatic PASS/FAIL comparison once one
  is supplied
- coverage tracking across generated test vectors

**Open questions to resolve when this is actually scoped for
implementation** (not answered now — just flagged so they aren't lost):

- How port direction/width/signedness get extracted: Icarus Verilog's
  own elaboration output can enumerate module ports, but signedness in
  particular may need actual parsing rather than relying on the
  simulator; needs investigation before committing to an approach.
- Where module interface inference should live relative to
  `CompilationService`/`WorkspaceManager` — likely a new service rather
  than extending either of those, to keep the normal compile path
  untouched.
- Exact rule for inferring "this looks sequential" (presence of a clock
  port by name/convention? an always_ff block? something else?) and
  what happens when that inference is ambiguous.

This entry is documentation only, per explicit instruction. No code for
this feature exists yet, and Milestone 5 (`CompilationService`,
`WorkspaceManager`, `/api/compile`) was not modified to add it.

## Architectural extension: notebook-wide module reuse & independent cell execution

**Status: implemented.** This was documented here first as
architecture-only, then fully implemented in a later session — see the
README's "Notebook-wide module reuse" section for the real
implementation (module discovery, dependency resolution,
`POST /api/notebook/simulate`, the module browser panel). The analysis
below is kept for historical record of the design reasoning; nothing
in it needed to be revised once implementation actually happened.

### The core idea

Two things that need to stay distinct:

- **A notebook cell is a UI/organizational unit.** Each HDL cell has its
  own Design (left) and Testbench (right) editor, its own Run action,
  and its own execution state/output — this is what M2 already built
  and it isn't changing.
- **A Verilog module is a compilation/source unit.** One Design editor
  may define more than one module; modules defined in one cell can be
  *instantiated* from another cell's Design; a future SystemVerilog
  package/interface split may not map 1:1 to a cell at all.

The compiler layer should eventually operate on module-level source
units gathered from across the notebook, not on the assumption that
"one cell's RTL = everything the compiler needs."

### What's already true today (verified against the code, not assumed)

- **Independent cell execution already exists.** A notebook can already
  hold any number of RTL+Testbench pairs (the `.rtlbook` schema is a
  flat `cells` array — see the README's notebook-format section — with
  no limit on how many linked pairs it contains). Each pair's `Run`
  calls `runCell(rtl.id)`, which computes just that pair's `blockRange`
  and updates only the cells in that block
  (`frontend/src/state/notebookStore.ts` — `blockIds.includes(c.id)`
  gates every state write in `runCell`). Running Cell 2 cannot touch
  Cell 1's `status`/`compileResult`, and vice versa. This already
  satisfies section 1 and section 7 of the feature request (independent
  execution; no cell's output overwrites another's) without any change.
- **Every compile/simulate request is already isolated server-side.**
  `POST /api/compile` and `POST /api/simulate` are stateless per call;
  each gets its own workspace (compile: an ephemeral temp dir; simulate:
  a persistent `data/simulations/{id}/` dir). Two different cells being
  run — even concurrently — never share a workspace or a compiled
  binary.
- **Nothing in the current request/response shape blocks the eventual
  multi-module case.** `CompileRequest`/`SimulateRequest` are
  `{rtl: str, testbench: str}` today, but this is a case of "not yet
  generalized," not "actively prevents it": a future addition (e.g. an
  optional list of additional module sources, or a new endpoint that
  takes a module list) is additive and doesn't require reshaping what
  exists. Same for the `.rtlbook` schema: cell content is just a string,
  so a module-name scanner can read it without any schema migration.

### What's genuinely new and NOT built yet

- **Module discovery**: parsing each Design editor's source to find
  `module <name> ... endmodule` declarations (and, separately, what
  modules it *instantiates*) is not implemented. This is intentionally
  a static-analysis step over cell content, not something stored as
  explicit notebook metadata — the notebook format doesn't need a new
  field for "this cell defines module X," since that's always derivable
  by re-scanning `content` at compile time. Keeping it derived (not
  stored) avoids a whole class of staleness bugs (metadata disagreeing
  with the code after an edit).
- **Dependency resolution**: building the `top → adder, multiplier` kind
  of graph, and using it to decide which cells' RTL to include when
  compiling a given cell. Per the feature request, an acceptable first
  implementation is "compile all notebook RTL sources together" rather
  than true dependency-pruned compilation — but see the naming-collision
  note below before even that simplified version ships.
- **Multi-module compilation.** `CompilationService.compile_in` writes
  exactly two files, `design.v` and `testbench.v`, from exactly one RTL
  string and one testbench string. Supporting "Cell 4's testbench, plus
  Cell 4/1/2's RTL" means this needs a sibling method that accepts
  *multiple* named RTL sources (e.g. one file per contributing cell) and
  one testbench — not a replacement for the current single-module path,
  since independent single-cell compilation (section 1) is the common
  case and should stay exactly as simple as it is now.
- **Source-mapped errors.** Today, a compile error's `file` is literally
  `"design.v"` or `"testbench.v"` (see `CompilationService`'s comment on
  why relative filenames are used) — accurate for a single-cell compile,
  but as soon as multiple cells' RTL are concatenated or compiled as
  separate files for one run, `file` needs to resolve back to *which
  cell* (and which side — Design or Testbench) it came from. The
  cleanest path: keep writing one file per contributing cell (e.g.
  `cell_<id>_design.v`) rather than concatenating sources into one
  blob, so the existing `file:line:` parsing in
  `CompilationService._parse_errors` keeps working unchanged and a
  thin lookup (filename → cell id) recovers cell identity — no need to
  invent a new source-map format.
- **Naming collisions.** If two cells both define a module with the
  same name (or a compiled-together set has an accidental duplicate),
  "compile everything together" breaks. Duplicate-module detection
  (section 9 in the request) needs to exist at least as a clear error
  *before* real dependency resolution ships — silently picking one
  definition over another would be a correctness trap.
- **Everything in the feature request's section 9 and 10** (jump-to-
  definition, autocomplete, module hierarchy visualization, and
  project/library scope beyond a single notebook) is explicitly future
  work with no architectural commitment made yet, other than: the
  `.rtlbook` schema's flat, string-content cell model doesn't preclude
  any of it — a "project" or "library" scope, when it exists, is a
  reasonable candidate for its own file/storage concept sitting
  alongside (not inside) today's per-notebook `NotebookManager`, rather
  than something bolted onto the notebook format itself.

### Preserved, unchanged, by this entry

Per the explicit instructions this entry was written under: the M2
two-column Design/Testbench layout, independent per-cell execution and
state, and all M1-M8 functionality are unmodified. See "Verified"
below.
