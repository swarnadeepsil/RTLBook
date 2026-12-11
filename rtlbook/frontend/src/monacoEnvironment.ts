/**
 * Monaco worker setup.
 *
 * We deliberately do NOT configure a dedicated web worker here. Monaco
 * falls back to running its (minimal) language services on the main
 * thread when no worker is registered, which is perfectly fine for a
 * generic/plaintext-mode editor like ours (no TS/JSON/CSS validation
 * running). Attempting to wire up `editor.worker.js` via
 * `new URL(..., import.meta.url)` hit a resolution bug in the
 * Rolldown-based Vite version this project is pinned to; self-hosting
 * Monaco itself (see loader.config in CodeEditor.tsx) is the part that
 * actually matters for offline use, so we're not blocking M2 on the
 * worker specifically. Revisit if real language services are added
 * (e.g. actual Verilog diagnostics) in a later milestone.
 */
export {};
