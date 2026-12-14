import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { COPY } from '@/content/copy';
// @ts-expect-error: plain ESM helper without types
import { extractSection8 } from '../scripts/extract-copy.mjs';

const root = path.join(import.meta.dirname, '..');
const spec = extractSection8(fs.readFileSync(path.join(root, 'BUILD_PROMPT.md'), 'utf8')) as Record<
  string,
  string
>;

describe('§8 copy is verbatim', () => {
  for (const k of ['8.1', '8.2', '8.3', '8.4', '8.5', '8.6'] as const) {
    it(`§${k} matches BUILD_PROMPT.md character for character`, () => {
      expect(COPY[k].title).toBe(spec[`${k}:title`]);
      expect(COPY[k].body).toBe(spec[k]);
    });
  }
  it('headline mode: §8.2 and §8.6 carry the headline-mode copy; the AI-mode copy sits in a comment', () => {
    expect(COPY['8.2'].body).toContain('Merik reviews the list and chooses what goes up.');
    // No AI-mode process steps ("AI models and labs" is a coverage area, not a process step).
    expect(COPY['8.2'].body).not.toMatch(/One AI model|second model|third model|written and checked by AI/i);
    expect(COPY['8.6'].body.split('\n')[0]).toBe(
      "- News items are publishers' headlines and short excerpts, chosen by Merik. His notes are labeled as his and are his opinion.",
    );
    const md = fs.readFileSync(path.join(root, 'BUILD_PROMPT.md'), 'utf8');
    const block = md.match(/<!-- use when mode = ai:[\s\S]*?-->/)?.[0] ?? '';
    expect(block).toContain('3. A second model writes each story using only its original source.');
    expect(block).toContain('- AI models write and check every news story (see Publishing Process).');
    // The extractor ignores the comment, so its headings don't leak into the site copy.
    expect(extractSection8(md)['8.2:title']).toBe('Publishing Process');
  });

  it('the spec still has the §8.6 placeholder (so prelaunch must flag it)', () => {
    expect(COPY['8.6'].body).toMatch(/\[\[Capital One/);
  });
});

describe('About page (built site)', () => {
  const file = path.join(root, 'out', 'about.html');
  it.skipIf(!fs.existsSync(file))('renders every [[…]] placeholder as-is, and every §8 sentence', () => {
    const html = fs.readFileSync(file, 'utf8');
    const text = html
      .replace(/<!--.*?-->/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&');
    for (const v of Object.values(COPY)) {
      for (const ph of v.body.match(/\[\[[^\]]+\]\]/g) ?? []) expect(text).toContain(ph);
      // Every sentence-ish fragment (between markup) of each section shows up in the page text.
      const plain = v.body
        .replace(/^>\s?/gm, '')
        .replace(/\*\*([^*]+)\*\*/g, '\n$1\n')
        .replace(/^(- |\d+\. )/gm, '');
      for (const frag of plain
        .split(/\n+| · |[()]/)
        .map((s) =>
          s
            .trim()
            .replace(/^[,:]\s*/, '')
            .replace(/[.:]$/, ''),
        )
        .filter((s) => s.length > 12)) {
        expect(text, `missing: ${frag}`).toContain(frag);
      }
    }
  });
});
