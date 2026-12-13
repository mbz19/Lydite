/**
 * Pagefind scope (built site): story lists on method pages and company profiles repeat other pages' headlines,
 * so they're `data-pagefind-ignore`. Otherwise a headline search also returns every page that lists that story.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const out = path.join(import.meta.dirname, '..', 'out');
const pages = [
  ['playbook/methods/cash-flow-underwriting.html', 'related'],
  ['directory/northwind-credit.html', 'stories'],
  ['news/northwind-to-acquire-tallow-data.html', 'related'],
] as const;

describe('search index scope (built site)', () => {
  for (const [file, id] of pages) {
    const p = path.join(out, file);
    it.skipIf(!fs.existsSync(p))(`${file}: the #${id} story list is excluded from search`, () => {
      const html = fs.readFileSync(p, 'utf8');
      const open = html.match(new RegExp(`<section[^>]*aria-labelledby="${id}"[^>]*>`))?.[0];
      expect(open).toBeDefined();
      expect(open).toContain('data-pagefind-ignore="all"');
      expect(html).toContain('data-pagefind-body');
    });
  }
});
