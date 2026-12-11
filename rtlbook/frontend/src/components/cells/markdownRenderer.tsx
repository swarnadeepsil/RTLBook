import type { ReactNode } from "react";

/**
 * Small, dependency-free markdown renderer.
 *
 * Deliberately not pulling in `marked`/`remark` for this — cell content
 * is short, and building React elements directly (rather than using
 * dangerouslySetInnerHTML) sidesteps any sanitization concerns entirely.
 * Supports the common subset: headers, bold, italic, inline code,
 * unordered lists, and paragraphs. Good enough for notebook explanations;
 * can be swapped for a real markdown library later without touching
 * the rest of the cell system.
 */

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  // order matters: code spans first so ** or * inside `code` isn't touched
  const pattern = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    if (match[1] !== undefined) {
      nodes.push(
        <code key={`${keyPrefix}-${i++}`} className="rounded bg-gray-100 px-1 py-0.5 font-mono text-[0.85em]">
          {match[1]}
        </code>
      );
    } else if (match[2] !== undefined) {
      nodes.push(<strong key={`${keyPrefix}-${i++}`}>{match[2]}</strong>);
    } else if (match[3] !== undefined) {
      nodes.push(<em key={`${keyPrefix}-${i++}`}>{match[3]}</em>);
    }
    lastIndex = pattern.lastIndex;
  }
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function renderMarkdown(source: string): ReactNode {
  const lines = source.split("\n");
  const blocks: ReactNode[] = [];
  let listBuffer: string[] = [];

  const flushList = (key: string) => {
    if (listBuffer.length === 0) return;
    blocks.push(
      <ul key={key} className="list-disc pl-5 space-y-0.5">
        {listBuffer.map((item, i) => (
          <li key={i}>{renderInline(item, `${key}-li-${i}`)}</li>
        ))}
      </ul>
    );
    listBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trimEnd();
    const key = `b-${idx}`;

    const headerMatch = /^(#{1,3})\s+(.*)$/.exec(line);
    const listMatch = /^[-*]\s+(.*)$/.exec(line);

    if (listMatch) {
      listBuffer.push(listMatch[1]);
      return;
    }
    flushList(`${key}-list`);

    if (headerMatch) {
      const level = headerMatch[1].length;
      const content = renderInline(headerMatch[2], key);
      if (level === 1) blocks.push(<h1 key={key} className="text-xl font-semibold">{content}</h1>);
      else if (level === 2) blocks.push(<h2 key={key} className="text-lg font-semibold">{content}</h2>);
      else blocks.push(<h3 key={key} className="text-base font-semibold">{content}</h3>);
    } else if (line.trim() === "") {
      // blank line: paragraph break, nothing to render directly
    } else {
      blocks.push(<p key={key}>{renderInline(line, key)}</p>);
    }
  });
  flushList("trailing-list");

  if (blocks.length === 0) {
    return <p className="italic text-gray-400">(empty)</p>;
  }
  return <div className="space-y-2 text-sm leading-relaxed">{blocks}</div>;
}
