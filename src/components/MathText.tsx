import { useMemo } from 'react';
import katex from 'katex';

type Part =
  | { kind: 'text'; value: string }
  | { kind: 'math'; html: string; display: boolean };

const MATH_RE = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;

function parse(text: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const m of text.matchAll(MATH_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) parts.push({ kind: 'text', value: text.slice(last, idx) });
    const token = m[0];
    const display = token.startsWith('$$');
    const tex = display ? token.slice(2, -2) : token.slice(1, -1);
    const html = katex.renderToString(tex, {
      displayMode: display,
      throwOnError: false,
      strict: 'ignore',
      output: 'html',
    });
    parts.push({ kind: 'math', html, display });
    last = idx + token.length;
  }
  if (last < text.length) parts.push({ kind: 'text', value: text.slice(last) });
  return parts;
}

/** `$...$`（インライン）と `$$...$$`（ディスプレイ）を KaTeX で描画するテキスト */
export default function MathText({ text, className = '' }: { text: string; className?: string }) {
  const parts = useMemo(() => parse(text), [text]);
  return (
    <div className={`whitespace-pre-wrap break-words ${className}`}>
      {parts.map((p, i) =>
        p.kind === 'text' ? (
          <span key={i}>{p.value}</span>
        ) : (
          <span
            key={i}
            className={p.display ? 'block overflow-x-auto overflow-y-hidden' : ''}
            dangerouslySetInnerHTML={{ __html: p.html }}
          />
        ),
      )}
    </div>
  );
}
