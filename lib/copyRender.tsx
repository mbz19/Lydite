/**
 * Renders §8 copy (content/copy.ts) without changing a word: paragraphs, "- " bullets, "1. " numbered
 * lists, "> " notes and **bold**. A section that is quoted throughout (the spec's way of marking verbatim
 * copy) renders as plain paragraphs; a partly quoted section renders its quoted lines as a note.
 */
import type { ReactNode } from 'react';
import { COPY, type CopyKey } from '@/content/copy';

type Block =
  | { kind: 'p'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'note'; paras: string[] };

export function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[\[[^\]]+\]\])/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**'))
      return (
        <strong key={i} className="text-ink font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    if (part.startsWith('[[') && part.endsWith(']]'))
      return (
        <mark
          key={i}
          data-placeholder=""
          className="bg-wash text-ink"
          title="Unresolved placeholder: listed by pnpm prelaunch"
        >
          {part}
        </mark>
      );
    return part;
  });
}

export function parseCopy(body: string): Block[] {
  let lines = body.split('\n');
  const nonEmpty = lines.filter((l) => l.trim() !== '');
  if (nonEmpty.every((l) => l.startsWith('>'))) lines = lines.map((l) => l.replace(/^>\s?/, ''));
  const blocks: Block[] = [];
  for (const raw of lines) {
    const line = raw.trimEnd();
    const last = blocks.at(-1);
    if (line.trim() === '') {
      blocks.push({ kind: 'p', text: '' });
      continue;
    }
    if (line.startsWith('>')) {
      const t = line.replace(/^>\s?/, '');
      if (last?.kind === 'note') {
        if (t === '') last.paras.push('');
        else if (last.paras.at(-1) === '') last.paras[last.paras.length - 1] = t;
        else last.paras.push(t);
      } else if (t) blocks.push({ kind: 'note', paras: [t] });
      continue;
    }
    const ul = line.match(/^- (.*)$/);
    if (ul) {
      if (last?.kind === 'ul') last.items.push(ul[1]);
      else blocks.push({ kind: 'ul', items: [ul[1]] });
      continue;
    }
    const ol = line.match(/^\d+\. (.*)$/);
    if (ol) {
      if (last?.kind === 'ol') last.items.push(ol[1]);
      else blocks.push({ kind: 'ol', items: [ol[1]] });
      continue;
    }
    blocks.push({ kind: 'p', text: line });
  }
  return blocks.filter(
    (b) => !(b.kind === 'p' && b.text === '') && !(b.kind === 'note' && b.paras.every((p) => !p)),
  );
}

export function CopyBlocks({ body, className = '' }: { body: string; className?: string }) {
  return (
    <div className={`text-ink-2 space-y-4 text-[17px] leading-[28px] ${className}`}>
      {parseCopy(body).map((b, i) => {
        if (b.kind === 'p') return <p key={i}>{inline(b.text)}</p>;
        if (b.kind === 'ul')
          return (
            <ul key={i} className="marker:text-ink-3 list-disc space-y-1.5 pl-5">
              {b.items.map((t, j) => (
                <li key={j}>{inline(t)}</li>
              ))}
            </ul>
          );
        if (b.kind === 'ol')
          return (
            <ol key={i} className="space-y-3">
              {b.items.map((t, j) => (
                <li key={j} className="flex gap-4">
                  <span className="tnum text-gold-ink w-6 shrink-0 font-mono text-[15px] leading-[28px]">
                    {j + 1}
                  </span>
                  <span>{inline(t)}</span>
                </li>
              ))}
            </ol>
          );
        return (
          <div key={i} className="border-rule bg-wash text-ink rounded-[4px] border px-5 py-4">
            {b.paras.filter(Boolean).map((p, j) => (
              <p key={j}>{inline(p)}</p>
            ))}
          </div>
        );
      })}
    </div>
  );
}

export function Copy({ k, className }: { k: CopyKey; className?: string }) {
  return <CopyBlocks body={COPY[k].body} className={className} />;
}

/** The part of a section from the line starting with `from` up to (not including) the line starting with `until`. */
export function copySlice(k: CopyKey, from: string, until?: string): string {
  const lines = COPY[k].body.split('\n');
  const a = lines.findIndex((l) => l.startsWith(from));
  const b = until ? lines.findIndex((l, i) => i > a && l.startsWith(until)) : -1;
  if (a < 0) throw new Error(`copySlice: "${from}" not in §${k}`);
  return lines.slice(a, b < 0 ? undefined : b).join('\n');
}
