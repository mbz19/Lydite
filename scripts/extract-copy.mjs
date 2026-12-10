// Extracts §8 subsections from BUILD_PROMPT.md exactly as written. Used to generate content/copy.ts
// and by tests/copy.test.ts to diff them. Each block is the text between the "### 8.x" heading and the
// next heading or "---", with surrounding blank lines trimmed. HTML comments are skipped.
import fs from 'node:fs';

export function extractSection8(md) {
  // HTML comments (e.g. the "use when mode = ai" copy) are not site copy.
  const lines = md.replace(/<!--[\s\S]*?-->\n?/g, '').split('\n');
  const start = lines.findIndex((l) => l.startsWith('## 8.'));
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## ') && !l.startsWith('## 8'));
  const body = lines.slice(start, end);
  const out = {};
  let key = null;
  let buf = [];
  const flush = () => {
    if (key)
      out[key] = buf
        .join('\n')
        .replace(/^\n+|\n+$/g, '')
        .replace(/\n+---\s*$/, '')
        .replace(/\n+$/, '');
  };
  for (const l of body) {
    const m = l.match(/^### (8\.\d) (.+)$/);
    if (m) {
      flush();
      key = m[1];
      out[`${key}:title`] = m[2];
      buf = [];
    } else if (key) buf.push(l);
  }
  flush();
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const md = fs.readFileSync(new URL('../BUILD_PROMPT.md', import.meta.url), 'utf8');
  const s = extractSection8(md);
  const keys = ['8.1', '8.2', '8.3', '8.4', '8.5', '8.6'];
  let ts = `/**\n * Site copy, verbatim from BUILD_PROMPT.md §8 (the source of truth). tests/copy.test.ts diffs this file\n * against the spec character for character. Do not edit by hand; ask Merik before changing §8, then run\n * \`node scripts/extract-copy.mjs > content/copy.ts\`. \`[[…]]\` placeholders render as-is (see \`pnpm prelaunch\`).\n */\n\n`;
  ts += `export const COPY = {\n`;
  for (const k of keys) {
    ts += `  '${k}': {\n    title: ${JSON.stringify(s[`${k}:title`])},\n    body: ${JSON.stringify(s[k])},\n  },\n`;
  }
  ts += `} as const;\n\nexport type CopyKey = keyof typeof COPY;\n`;
  process.stdout.write(ts);
}
