import type * as Monaco from "monaco-editor";

/**
 * Registers "verilog" and "systemverilog" as Monaco languages.
 *
 * Monaco has no built-in definition for either, so this provides:
 *  - a Monarch tokenizer (syntax highlighting) using standard token
 *    categories (keyword, type, comment, string, number, delimiter)
 *    so the existing "vs-dark" theme colors it correctly without a
 *    custom theme
 *  - language configuration: comments, bracket pairs, auto-closing
 *    pairs (needed for bracket matching / auto-close)
 *  - a folding range provider for Verilog's word-delimited blocks
 *    (module/endmodule, begin/end, case/endcase, etc.) since Monaco's
 *    built-in folding only understands brace/indentation folding out
 *    of the box, not these word pairs
 *
 * Idempotent: safe to call from every CodeEditor mount.
 */

let registered = false;

const COMMON_KEYWORDS = [
  "module", "endmodule", "input", "output", "inout", "wire", "reg", "tri",
  "always", "always_comb", "always_ff", "always_latch", "initial", "final",
  "begin", "end", "if", "else", "case", "casex", "casez", "endcase", "default",
  "for", "while", "do", "repeat", "forever", "function", "endfunction",
  "task", "endtask", "parameter", "localparam", "defparam", "assign",
  "posedge", "negedge", "edge", "generate", "endgenerate", "genvar",
  "instance", "specify", "endspecify", "primitive", "endprimitive",
  "table", "endtable", "fork", "join", "join_any", "join_none", "disable",
  "wait", "force", "release", "deassign", "supply0", "supply1",
  "return", "break", "continue", "void", "this", "super", "new",
];

const SYSTEMVERILOG_EXTRA_KEYWORDS = [
  "logic", "bit", "byte", "shortint", "longint", "int", "integer", "real",
  "shortreal", "time", "string", "void", "chandle", "event",
  "typedef", "enum", "struct", "union", "packed", "unpacked",
  "interface", "endinterface", "modport", "class", "endclass", "extends",
  "implements", "package", "endpackage", "import", "export",
  "program", "endprogram", "clocking", "endclocking",
  "automatic", "static", "virtual", "const", "rand", "randc",
  "constraint", "covergroup", "endgroup", "coverpoint", "cross", "bins",
  "property", "endproperty", "sequence", "endsequence",
  "assert", "assume", "cover", "restrict", "bind",
  "unique", "unique0", "priority", "foreach", "inside", "dist",
  "ref", "context", "pure", "extern", "local", "protected",
  "typedef", "type", "signed", "unsigned",
];

const TYPE_LIKE = new Set([
  "wire", "reg", "tri", "logic", "bit", "byte", "shortint", "longint",
  "int", "integer", "real", "shortreal", "time", "string", "chandle",
  "event", "supply0", "supply1", "signed", "unsigned",
]);

function buildMonarchLanguage(extraKeywords: string[]): Monaco.languages.IMonarchLanguage {
  const allKeywords = [...COMMON_KEYWORDS, ...extraKeywords];
  const keywords = allKeywords.filter((k) => !TYPE_LIKE.has(k));
  const typeKeywords = allKeywords.filter((k) => TYPE_LIKE.has(k));

  return {
    defaultToken: "",
    tokenPostfix: ".verilog",
    keywords,
    typeKeywords,

    operators: [
      "=", "<=", "=>", "==", "!=", "===", "!==", "&&", "||", "!", "~",
      "&", "|", "^", "~&", "~|", "~^", "<<", ">>", "<<<", ">>>",
      "+", "-", "*", "/", "%", "**", "<", ">", "<=", ">=", "?", ":",
    ],

    symbols: /[=><!~?:&|+\-*/^%]+/,

    tokenizer: {
      root: [
        // compiler directives: `include, `define, `ifdef, `timescale, ...
        [/`[a-zA-Z_]\w*/, "keyword.directive"],

        // identifiers and keywords
        [/[a-zA-Z_]\w*/, {
          cases: {
            "@typeKeywords": "type",
            "@keywords": "keyword",
            "@default": "identifier",
          },
        }],

        { include: "@whitespace" },

        // numbers: sized literals like 4'b1010, 8'hFF, plain decimals/reals
        [/\d+'[bBoOdDhH][0-9a-fA-Fxz_XZ]+/, "number.hex"],
        [/\d*\.\d+([eE][-+]?\d+)?/, "number.float"],
        [/\d+/, "number"],

        // strings
        [/"([^"\\]|\\.)*"/, "string"],

        [/[{}()[\]]/, "@brackets"],
        [/@symbols/, {
          cases: {
            "@operators": "operator",
            "@default": "",
          },
        }],

        [/[;,.]/, "delimiter"],
      ],

      whitespace: [
        [/[ \t\r\n]+/, ""],
        [/\/\*/, "comment", "@comment"],
        [/\/\/.*$/, "comment"],
      ],

      comment: [
        [/[^/*]+/, "comment"],
        [/\*\//, "comment", "@pop"],
        [/[/*]/, "comment"],
      ],
    },
  };
}

const LANGUAGE_CONFIG: Monaco.languages.LanguageConfiguration = {
  comments: { lineComment: "//", blockComment: ["/*", "*/"] },
  brackets: [
    ["{", "}"],
    ["[", "]"],
    ["(", ")"],
  ],
  autoClosingPairs: [
    { open: "{", close: "}" },
    { open: "[", close: "]" },
    { open: "(", close: ")" },
    { open: '"', close: '"' },
  ],
  surroundingPairs: [
    { open: "{", close: "}" },
    { open: "[", close: "]" },
    { open: "(", close: ")" },
    { open: '"', close: '"' },
  ],
};

// word-delimited block pairs, checked as whole-word matches against each
// line's first significant token (open) or any occurrence (close)
const BLOCK_PAIRS: Array<[open: RegExp, close: RegExp]> = [
  [/\bmodule\b/, /\bendmodule\b/],
  [/\bfunction\b/, /\bendfunction\b/],
  [/\btask\b/, /\bendtask\b/],
  [/\bbegin\b/, /\bend\b/],
  [/\bcase[xz]?\b/, /\bendcase\b/],
  [/\bclass\b/, /\bendclass\b/],
  [/\binterface\b/, /\bendinterface\b/],
  [/\bpackage\b/, /\bendpackage\b/],
  [/\bprogram\b/, /\bendprogram\b/],
  [/\bgenerate\b/, /\bendgenerate\b/],
  [/\bcovergroup\b/, /\bendgroup\b/],
  [/\bproperty\b/, /\bendproperty\b/],
  [/\bsequence\b/, /\bendsequence\b/],
  [/\bclocking\b/, /\bendclocking\b/],
  [/\bspecify\b/, /\bendspecify\b/],
  [/\bprimitive\b/, /\bendprimitive\b/],
  [/\btable\b/, /\bendtable\b/],
];

function createFoldingProvider(): Monaco.languages.FoldingRangeProvider {
  return {
    provideFoldingRanges(model) {
      const lines = model.getLinesContent();
      const ranges: Monaco.languages.FoldingRange[] = [];
      // one stack per pair-kind so mismatched/nested different block types
      // don't confuse each other
      const stacks: number[][] = BLOCK_PAIRS.map(() => []);

      lines.forEach((lineText, i) => {
        const lineNumber = i + 1;
        // strip line comments so `// begin` doesn't get matched
        const codePart = lineText.split("//")[0];

        BLOCK_PAIRS.forEach(([openRe, closeRe], pairIdx) => {
          if (openRe.test(codePart)) {
            stacks[pairIdx].push(lineNumber);
          }
          // don't treat the same line's close as closing its own open
          // (e.g. "endmodule" alone is fine; this guards against
          // single-line constructs like inline case statements)
          if (closeRe.test(codePart) && !openRe.test(codePart)) {
            const start = stacks[pairIdx].pop();
            if (start !== undefined && lineNumber > start) {
              ranges.push({ start, end: lineNumber, kind: undefined });
            }
          }
        });
      });

      return ranges;
    },
  };
}

export function registerVerilogLanguages(monaco: typeof Monaco) {
  if (registered) return;
  registered = true;

  monaco.languages.register({ id: "verilog", extensions: [".v"] });
  monaco.languages.register({ id: "systemverilog", extensions: [".sv", ".svh"] });

  monaco.languages.setMonarchTokensProvider("verilog", buildMonarchLanguage([]));
  monaco.languages.setMonarchTokensProvider(
    "systemverilog",
    buildMonarchLanguage(SYSTEMVERILOG_EXTRA_KEYWORDS)
  );

  monaco.languages.setLanguageConfiguration("verilog", LANGUAGE_CONFIG);
  monaco.languages.setLanguageConfiguration("systemverilog", LANGUAGE_CONFIG);

  monaco.languages.registerFoldingRangeProvider("verilog", createFoldingProvider());
  monaco.languages.registerFoldingRangeProvider("systemverilog", createFoldingProvider());
}
