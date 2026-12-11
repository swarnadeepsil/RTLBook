import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import Editor, { loader, type OnMount } from "@monaco-editor/react";
import type * as MonacoNS from "monaco-editor";
import * as monaco from "monaco-editor";
import type { CodeLanguage } from "../../types/notebook";
import { registerVerilogLanguages } from "./verilogLanguage";

// Self-host Monaco instead of the @monaco-editor/react default of
// fetching it from a CDN at runtime. Matters for this project in
// particular: EDA/lab environments often run on restricted or
// offline networks, so a code editor that silently depends on CDN
// access at startup is a bad default.
loader.config({ monaco });

// Registered once, the first time any CodeEditor is used - see
// verilogLanguage.ts for why this needs to happen exactly once.
registerVerilogLanguages(monaco);

const DEFAULT_HEIGHT = 220;
const MIN_HEIGHT = 120;

interface CodeEditorProps {
  value: string;
  language: CodeLanguage;
  onChange: (value: string) => void;
  /** Called when the user presses Ctrl+Enter (Cmd+Enter on Mac) inside
   * this editor. Wired to "run the cell this editor belongs to" by the
   * caller - the editor itself has no notion of cells. */
  onRunRequest?: () => void;
  height?: number;
}

/** Imperative handle exposed via ref - used by the compilation output
 * panel (M6) to jump to the line a compiler error came from. Kept as a
 * minimal imperative API rather than a `revealLine` prop, since "jump to
 * X" is an instantaneous action/event, not a piece of state the editor
 * should continuously reflect. */
export interface CodeEditorHandle {
  revealLine: (line: number) => void;
}

/**
 * Monaco wrapper for Verilog/SystemVerilog source cells.
 *
 * Content is fully controlled by the caller (`value`/`onChange`) - the
 * notebook store remains the single source of truth for cell content,
 * this component holds no content state of its own beyond the resize
 * handle's height.
 */
export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(function CodeEditor(
  { value, language, onChange, onRunRequest, height = DEFAULT_HEIGHT },
  ref
) {
  const [editorHeight, setEditorHeight] = useState(height);
  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<MonacoNS.editor.IStandaloneCodeEditor | null>(null);

  const handleMount: OnMount = (editor, monacoInstance) => {
    editorRef.current = editor;
    editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.Enter, () => {
      onRunRequest?.();
    });
  };

  useImperativeHandle(ref, () => ({
    revealLine(line: number) {
      const editor = editorRef.current;
      if (!editor) return;
      editor.revealLineInCenter(line);
      editor.setPosition({ lineNumber: line, column: 1 });
      editor.focus();
    },
  }));

  // Native CSS resize handle (bottom-right corner drag). `automaticLayout`
  // on the Editor makes Monaco re-measure itself whenever the container's
  // size changes, so no manual layout() call is needed here - we just
  // need to know the new height to keep it from resizing to a slice.
  function handleResizeEnd() {
    if (containerRef.current) {
      setEditorHeight(containerRef.current.offsetHeight);
    }
  }

  return (
    <div
      ref={containerRef}
      className="resize-y overflow-hidden"
      style={{ height: editorHeight, minHeight: MIN_HEIGHT }}
      onMouseUp={handleResizeEnd}
    >
      <Editor
        height="100%"
        language={language}
        theme="vs-dark"
        value={value}
        onChange={(v) => onChange(v ?? "")}
        onMount={handleMount}
        options={{
          minimap: { enabled: false },
          fontSize: 13,
          scrollBeyondLastLine: false,
          automaticLayout: true,
          wordWrap: "on",
          padding: { top: 8, bottom: 8 },
          lineNumbers: "on",
          matchBrackets: "always",
          folding: true,
          foldingStrategy: "auto",
          renderLineHighlight: "line",
        }}
      />
    </div>
  );
});
