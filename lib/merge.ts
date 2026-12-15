/**
 * Merge and dedupe company records from every source (§7a).
 *
 * 1. Match by slug (after applying explicit aliases from content/data/aliases.json). If slugs differ, records
 *    from *different* sources match by normalized website domain. Never by name alone.
 * 2. Precedence when both records have a field: manual > infra > watchlist > fdic > fed-lbr > yc-directory.
 *    Field by field; each kept figure brings its own footnote. Footnotes are combined and renumbered.
 * 3. Union segment, products, watchFor. ycBatch and oneLiner always come from YC.
 * 4. `sources` lists every contributing source.
 * 5. One log line per merge. Two records from the same source sharing a domain with different slugs and no
 *    alias is an error (the build fails).
 */
import type { Alias, Company, CompanySource, Footnote } from './schema';

export const PRECEDENCE: CompanySource[] = [
  'manual',
  'infra',
  'watchlist',
  'fdic',
  'fed-lbr',
  'yc-directory',
];

export function sourceOf(c: Company): CompanySource {
  return c.source ?? 'manual';
}
function rankOf(c: Company): number {
  return PRECEDENCE.indexOf(sourceOf(c));
}

/** Lowercase host without protocol, `www.` or path. Empty string when absent. */
export function normalizeDomain(website: string | null | undefined): string {
  if (!website) return '';
  let s = website.trim().toLowerCase();
  s = s.replace(/^[a-z]+:\/\//, '');
  s = s.split(/[/?#]/)[0];
  s = s.replace(/^www\./, '').replace(/:\d+$/, '');
  return s;
}

export interface MergeResult {
  companies: Company[];
  log: string[];
  errors: string[];
}

const UNION_FIELDS = ['segment', 'products', 'watchFor', 'unconfirmed'] as const;
/** Fields holding a footnote number (AI-infrastructure facts); remapped like figures when footnotes are renumbered. */
const FOOTNOTE_REF_FIELDS = ['listingFootnote', 'edgarFootnote', 'statusFootnote', 'nameFootnote'] as const;
const YC_FIELDS = ['ycBatch', 'oneLiner'] as const;
const SKIP_FIELDS = new Set<string>([
  'slug',
  'footnotes',
  'source',
  'sources',
  'aliases',
  'fundingTotal',
  'lastRound',
  'assets',
  'partners',
  'lastChecked',
  'addedAt',
  'undisclosed',
  'sample',
  'bulkImport',
  ...UNION_FIELDS,
  ...YC_FIELDS,
  ...FOOTNOTE_REF_FIELDS,
]);

function isPresent(v: unknown): boolean {
  if (v === null || v === undefined) return false;
  if (typeof v === 'string') return v.trim() !== '';
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object')
    return Object.values(v as object).some((x) => x !== null && x !== undefined && x !== '');
  return true;
}

class UnionFind {
  parent = new Map<number, number>();
  find(x: number): number {
    if (!this.parent.has(x)) this.parent.set(x, x);
    const p = this.parent.get(x)!;
    if (p === x) return x;
    const r = this.find(p);
    this.parent.set(x, r);
    return r;
  }
  union(a: number, b: number) {
    this.parent.set(this.find(a), this.find(b));
  }
}

export function mergeCompanies(records: Company[], aliases: Alias[] = []): MergeResult {
  const log: string[] = [];
  const errors: string[] = [];
  const aliasMap = new Map(aliases.map((a) => [a.slug, a.aliasOf]));
  const canonical = (slug: string) => {
    let s = slug;
    const seen = new Set<string>();
    while (aliasMap.has(s) && !seen.has(s)) {
      seen.add(s);
      s = aliasMap.get(s)!;
    }
    return s;
  };

  const uf = new UnionFind();
  records.forEach((_, i) => uf.find(i));

  // 1a. Slug match (with aliases)
  const bySlug = new Map<string, number>();
  records.forEach((r, i) => {
    const key = canonical(r.slug);
    if (bySlug.has(key)) uf.union(i, bySlug.get(key)!);
    else bySlug.set(key, i);
  });

  // 1b. Domain match across different sources; same-source collisions must be aliased.
  const byDomain = new Map<string, number[]>();
  records.forEach((r, i) => {
    const d = normalizeDomain(r.website);
    if (!d) return;
    byDomain.set(d, [...(byDomain.get(d) ?? []), i]);
  });
  for (const [domain, idxs] of byDomain) {
    for (let a = 0; a < idxs.length; a++) {
      for (let b = a + 1; b < idxs.length; b++) {
        const ra = records[idxs[a]];
        const rb = records[idxs[b]];
        if (uf.find(idxs[a]) === uf.find(idxs[b])) continue;
        if (sourceOf(ra) === sourceOf(rb)) {
          errors.push(
            `domain collision: ${ra.slug} and ${rb.slug} (${sourceOf(ra)}) share ${domain}. ` +
              `Add an aliasOf entry to content/data/aliases.json or fix the website.`,
          );
        } else {
          uf.union(idxs[a], idxs[b]);
        }
      }
    }
  }

  // Group
  const groups = new Map<number, Company[]>();
  records.forEach((r, i) => {
    const root = uf.find(i);
    groups.set(root, [...(groups.get(root) ?? []), r]);
  });

  const companies: Company[] = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      const only = group[0];
      companies.push({ ...only, sources: only.sources ?? [sourceOf(only)] });
      continue;
    }
    const merged = mergeGroup(group, canonical);
    if (group.some((g) => g.sample) && group.some((g) => !g.sample)) {
      errors.push(`merge mixes sample and real records: ${group.map((g) => g.slug).join(', ')}`);
    }
    companies.push(merged);
    log.push(`merged ${merged.slug}: ${merged.sources!.join(' + ')}`);
  }

  return { companies, log, errors };
}

function mergeGroup(group: Company[], canonical: (s: string) => string): Company {
  // Highest precedence first; ties keep input order.
  const ordered = [...group].sort((a, b) => rankOf(a) - rankOf(b));
  const winner = ordered[0];

  // Canonical slug: an explicit alias target present in the group wins, else the top-precedence record's slug.
  const aliasTarget = group.map((g) => canonical(g.slug)).find((s) => group.some((g) => g.slug === s));
  const slug = aliasTarget ?? winner.slug;

  // Footnotes: combine (dedupe by URL) and renumber 1..N per profile.
  const footnotes: Footnote[] = [];
  const remap = new Map<Company, Map<number, number>>();
  for (const rec of ordered) {
    const m = new Map<number, number>();
    for (const f of rec.footnotes) {
      let existing = footnotes.find((x) => x.url === f.url);
      if (!existing) {
        existing = { ...f, n: footnotes.length + 1 };
        footnotes.push(existing);
      }
      m.set(f.n, existing.n);
    }
    remap.set(rec, m);
  }
  const fn = (rec: Company, n: number) => remap.get(rec)!.get(n) ?? n;

  const out: Record<string, unknown> = {};

  // Scalar/other fields by precedence.
  const keys = new Set(group.flatMap((g) => Object.keys(g)));
  for (const k of keys) {
    if (SKIP_FIELDS.has(k)) continue;
    const from = ordered.find((r) => isPresent((r as Record<string, unknown>)[k]));
    if (from) out[k] = (from as Record<string, unknown>)[k];
  }

  // Figures by precedence, with their footnotes remapped.
  const fundingFrom = ordered.find((r) => r.fundingTotal);
  if (fundingFrom?.fundingTotal)
    out.fundingTotal = {
      ...fundingFrom.fundingTotal,
      footnote: fn(fundingFrom, fundingFrom.fundingTotal.footnote),
    };
  const roundFrom = ordered.find((r) => r.lastRound);
  if (roundFrom?.lastRound)
    out.lastRound = { ...roundFrom.lastRound, footnote: fn(roundFrom, roundFrom.lastRound.footnote) };
  const assetsFrom = ordered.find((r) => r.assets);
  if (assetsFrom?.assets)
    out.assets = { ...assetsFrom.assets, footnote: fn(assetsFrom, assetsFrom.assets.footnote) };
  const partnersFrom = ordered.find((r) => r.partners.length > 0);
  out.partners = partnersFrom
    ? partnersFrom.partners.map((p) => ({ ...p, footnote: fn(partnersFrom, p.footnote) }))
    : [];

  // Footnote references travel with the record that set them.
  for (const k of FOOTNOTE_REF_FIELDS) {
    const from = ordered.find((r) => typeof r[k] === 'number');
    if (from) out[k] = fn(from, from[k] as number);
  }

  // Unions
  for (const k of UNION_FIELDS) {
    const vals = ordered.flatMap((r) => ((r as Record<string, unknown>)[k] as string[] | undefined) ?? []);
    if (vals.length || k === 'unconfirmed' || k === 'segment') out[k] = [...new Set(vals)];
  }
  // YC-only fields
  const yc = group.find((r) => sourceOf(r) === 'yc-directory');
  for (const k of YC_FIELDS) {
    const v = yc?.[k] ?? ordered.find((r) => r[k])?.[k];
    if (v) out[k] = v;
  }

  // Undisclosed: union, minus anything the merged record now sources.
  const und = new Set(ordered.flatMap((r) => r.undisclosed ?? []));
  if (out.fundingTotal) und.delete('fundingTotal');
  if (out.lastRound) und.delete('lastRound');
  if (out.assets) und.delete('assets');
  if ((out.partners as unknown[]).length) und.delete('partners');
  if (und.size) out.undisclosed = [...und];

  const checked = ordered.map((r) => r.lastChecked).filter(Boolean) as string[];
  if (checked.length) out.lastChecked = checked.sort().at(-1);
  out.addedAt = ordered.map((r) => r.addedAt).sort()[0];
  out.slug = slug;
  out.source = sourceOf(winner);
  out.sources = [...new Set(ordered.map(sourceOf))];
  out.aliases = [...new Set(group.map((g) => g.slug).filter((s) => s !== slug))];
  out.footnotes = footnotes;
  out.sample = group.every((g) => g.sample);
  out.bulkImport = group.every((g) => g.bulkImport);
  // Merged segments include curated ones from a higher-precedence source, so they are no longer "auto".
  out.segmentAuto = false;
  return out as Company;
}
