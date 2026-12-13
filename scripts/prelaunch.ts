/**
 * Pre-launch checklist (§12). Prints every problem and exits non-zero if there are any.
 * Run `pnpm build` first so rendered pages in out/ are checked too.
 */
import fs from 'node:fs';
import path from 'node:path';
import { COPY } from '../content/copy';
import { siteConfig } from '../site.config';

const root = path.join(import.meta.dirname, '..');
const problems: string[] = [];
const notes: string[] = [];
const PLACEHOLDER = /\[\[[^\]]+\]\]/g;

// 1. [[…]] placeholders in rendered copy.
const found = new Map<string, Set<string>>();
const add = (text: string, where: string) => {
  for (const m of text.match(PLACEHOLDER) ?? []) {
    if (!found.has(m)) found.set(m, new Set());
    found.get(m)!.add(where);
  }
};
for (const [k, v] of Object.entries(COPY)) add(v.body, `§${k} ${v.title} (content/copy.ts)`);
for (const d of siteConfig.disclosures) add(d.text, 'site.config.ts disclosures');
const out = path.join(root, 'out');
if (fs.existsSync(out)) {
  const walk = (dir: string): string[] =>
    fs
      .readdirSync(dir, { withFileTypes: true })
      .flatMap((e) =>
        e.isDirectory()
          ? walk(path.join(dir, e.name))
          : e.name.endsWith('.html')
            ? [path.join(dir, e.name)]
            : [],
      );
  const pages = walk(out);
  let withPh = 0;
  for (const f of pages) {
    // Visible markup only: the inline RSC payload in <script> uses [[…]] arrays of its own.
    const html = fs
      .readFileSync(f, 'utf8')
      .replace(/<script[\s\S]*?<\/script>/g, '')
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&');
    const hits = html.match(PLACEHOLDER) ?? [];
    if (hits.length) withPh++;
    hits.forEach((h) => add(h, `out/${path.relative(out, f)}`));
  }
  notes.push(`checked ${pages.length} built pages: ${withPh} show a [[…]] placeholder`);
} else {
  notes.push('out/ not found: run `pnpm build` first to check rendered pages too');
}
for (const [ph, where] of found) {
  const w = [...where];
  const shown = w.length > 4 ? [...w.slice(0, 4), `and ${w.length - 4} more`] : w;
  problems.push(`Placeholder ${ph}\n      in: ${shown.join('; ')}`);
}

// 2. Seed posts still present.
const SEED_POSTS = [
  'why-lydite',
  'touchstone-and-your-credit-score',
  'how-this-site-checks-its-sources',
  'what-a-new-ai-model-release-means-for-your-bank-app',
];
const postsDir = path.join(root, 'content', 'posts');
const postFiles = fs.existsSync(postsDir) ? fs.readdirSync(postsDir) : [];
for (const slug of SEED_POSTS) {
  const hit = postFiles.filter(
    (f) =>
      f.replace(/\.(mdx|md|html|yml)$/, '') === slug ||
      fs.readFileSync(path.join(postsDir, f), 'utf8').includes(`slug: ${slug}`),
  );
  if (hit.length) problems.push(`Seed post "${slug}" is still in content/posts (${hit.join(', ')})`);
}

// 3. Buttondown username still the placeholder.
if (siteConfig.buttondown.username === 'lydite')
  problems.push('Buttondown username is still "lydite" (site.config.ts TODO)');

// 4. x.enabled misconfigured: enabled with no real accounts/posts would show nothing real.
const xposts = JSON.parse(fs.readFileSync(path.join(root, 'content/data/xposts.json'), 'utf8')) as {
  sample: boolean;
}[];
const xAccounts = path.join(root, 'pipeline', 'x_accounts.yaml');
const hasAccounts = fs.existsSync(xAccounts) && /^\s*-\s/m.test(fs.readFileSync(xAccounts, 'utf8'));
if (siteConfig.x.enabled && (!hasAccounts || !xposts.some((p) => !p.sample)))
  problems.push(
    'x.enabled is true but there are no X accounts in pipeline/x_accounts.yaml or no real X posts; On X would be empty or sample-only',
  );
if (!siteConfig.x.enabled)
  notes.push('x.enabled is false: On X is hidden in production (expected until API access)');

// 5. Sample records that would render in production.
if (siteConfig.showSamples) {
  const dataDir = path.join(root, 'content', 'data');
  const counts: string[] = [];
  for (const f of fs.readdirSync(dataDir).filter((f) => f.endsWith('.json'))) {
    const v = JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8'));
    // Sample stories have their own switch (siteConfig.showSampleStories).
    if (f === 'stories.json' && !siteConfig.showSampleStories) continue;
    if (Array.isArray(v)) {
      const n = v.filter((r) => r && r.sample === true).length;
      if (n) counts.push(`${f}: ${n}`);
    }
  }
  if (counts.length)
    problems.push(
      `showSamples is true, so these sample records render in production:\n      ${counts.join(', ')}`,
    );
}

// Other TODOs worth a look before launch (informational).
if (siteConfig.feedbackEmail === 'feedback@lydite.com')
  notes.push('feedbackEmail is the placeholder feedback@lydite.com (site.config.ts TODO)');
notes.push(`site url is ${siteConfig.url} (site.config.ts TODO: confirm the production domain)`);

console.log('\n▲ Lydite pre-launch checklist\n');
for (const n of notes) console.log(`  · ${n}`);
console.log('');
if (problems.length) {
  for (const p of problems) console.log(`  ✗ ${p}`);
  console.log(`\n  ${problems.length} problem${problems.length === 1 ? '' : 's'} to fix before launch.\n`);
  process.exit(1);
}
console.log('  ✓ ready to launch\n');
