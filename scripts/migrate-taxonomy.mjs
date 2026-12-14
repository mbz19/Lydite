#!/usr/bin/env node
/**
 * One-time taxonomy migration for the AI-infrastructure pivot (Phase 1, branch pivot-ai-infra).
 *
 *   node scripts/migrate-taxonomy.mjs --dry-run   # print the plan + write pipeline/out/taxonomy-migration.csv
 *   node scripts/migrate-taxonomy.mjs             # apply to content/data/stories.json and pipeline/review/queue.json
 *
 * Changes ONLY `section` and `aiTopic` (taxonomy), plus `regStatus` where an override moves a story to Regulation. Never touches slug, headline, excerpt, note, reviewedBy or any
 * other field. Idempotent: records already in the new taxonomy are left as they are, so it can be re-run after
 * more stories are approved on main (run it again right before merging the branch).
 *
 * Mapping:
 *   fintech, companies → money          (Your Money absorbs fintech; Merik, 2026-12-14)
 *   ai-tech            → infra           when an infrastructure term matches (aiTopic = first matching infra topic)
 *                      → models          otherwise (aiTopic removed: it is infra-only now)
 *   money, regulation, papers, on-x     → unchanged
 * Per-slug corrections live in scripts/taxonomy-overrides.json ({ "<slug>": { "section": …, "aiTopic"?: …,
 * "regStatus"?: … } }; a move to regulation needs a regStatus, since regulation stories need agency + regStatus)
 * and always win over the rules.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const FILES = ['content/data/stories.json', 'pipeline/review/queue.json'];
const OVERRIDES = 'scripts/taxonomy-overrides.json';
const CSV_OUT = 'pipeline/out/taxonomy-migration.csv';
const dryRun = process.argv.includes('--dry-run');

const REG_STATUSES = [
  'proposed',
  'final-rule',
  'guidance',
  'enforcement',
  'speech',
  'decision',
  'data-release',
  'research',
];
const NEW_SECTIONS = new Set(['infra', 'models', 'papers', 'money', 'regulation', 'on-x']);
const INFRA_TOPICS = ['data-centers', 'chips', 'power-grid', 'capex-financing', 'neoclouds', 'policy'];

// An ai-tech story is infrastructure only when one of these appears in its headline or excerpt.
const INFRA_TERMS = [
  'data center',
  'data centers',
  'data centre',
  'data centres',
  'datacenter',
  'hyperscaler',
  'hyperscalers',
  'capex',
  'neocloud',
  'neoclouds',
  'GPU',
  'GPUs',
  'chip',
  'chips',
  'chipmaker',
  'semiconductor',
  'semiconductors',
  'Nvidia',
  'NVDA',
  'AMD',
  'Broadcom',
  'AVGO',
  'Micron',
  'SK Hynix',
  'TSMC',
  'ASML',
  'HBM',
  'AI memory',
  'Sandisk',
  'NetApp',
  'storage',
  'power',
  'grid',
  'electricity',
  'nuclear',
  'utility',
  'utilities',
  'cooling',
  'heat pump',
  'CoreWeave',
  'Nebius',
  'Crusoe',
  'Lambda',
];
// First match wins, in this order. "policy" first: an export-control story about chips is a policy story.
const TOPIC_TERMS = [
  [
    'policy',
    [
      'export control',
      'export controls',
      'loophole',
      'loopholes',
      'tariff',
      'tariffs',
      'trade tensions',
      'FERC',
      'permitting',
      'interconnection',
      'executive order',
      'utility commission',
      'moratorium',
      'CHIPS Act',
      'Commerce Department',
      'Xi',
    ],
  ],
  ['neoclouds', ['neocloud', 'neoclouds', 'CoreWeave', 'Nebius', 'Crusoe', 'Lambda']],
  ['capex-financing', ['capex', 'financing', 'bond', 'bonds', 'debt', 'lease', 'leases']],
  // Cooling before power: "heat pump startup … to cool data centers" mentions power but is a cooling story.
  ['data-centers', ['cooling', 'cool data centers', 'heat pump']],
  ['power-grid', ['power', 'grid', 'electricity', 'nuclear', 'utility', 'utilities', 'water']],
  [
    'data-centers',
    ['data center', 'data centers', 'data centre', 'data centres', 'datacenter', 'hyperscaler', 'storage'],
  ],
  [
    'chips',
    [
      'GPU',
      'GPUs',
      'chip',
      'chips',
      'chipmaker',
      'semiconductor',
      'semiconductors',
      'Nvidia',
      'NVDA',
      'AMD',
      'Broadcom',
      'AVGO',
      'Micron',
      'SK Hynix',
      'TSMC',
      'ASML',
      'HBM',
      'AI memory',
      'Sandisk',
      'NetApp',
    ],
  ],
];

const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const matcher = (terms) => new RegExp(`(?<![A-Za-z0-9])(${terms.map(esc).join('|')})(?![A-Za-z0-9])`, 'gi');
const INFRA_RE = matcher(INFRA_TERMS);
const hits = (re, text) => [...new Set([...text.matchAll(re)].map((m) => m[1]))];

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function loadOverrides() {
  const p = path.join(ROOT, OVERRIDES);
  if (!fs.existsSync(p)) return {};
  const o = readJson(OVERRIDES);
  for (const [slug, v] of Object.entries(o)) {
    if (slug.startsWith('_')) continue;
    if (!NEW_SECTIONS.has(v.section))
      throw new Error(`${OVERRIDES}: ${slug} has unknown section ${v.section}`);
    if (v.section === 'infra' && !INFRA_TOPICS.includes(v.aiTopic))
      throw new Error(`${OVERRIDES}: ${slug} is infra but aiTopic ${v.aiTopic} is not an infra topic`);
    if (v.regStatus && v.section !== 'regulation')
      throw new Error(`${OVERRIDES}: ${slug} sets regStatus but its section is ${v.section}`);
    if (v.regStatus && !REG_STATUSES.includes(v.regStatus))
      throw new Error(`${OVERRIDES}: ${slug} has unknown regStatus ${v.regStatus}`);
  }
  return o;
}

/** Returns { section, aiTopic|undefined, why, flag } for one record (the record itself is not modified). */
export function plan(s, overrides = {}) {
  const text = `${s.headline} ${s.excerpt ?? ''}`;
  const o = overrides[s.slug];
  if (o)
    return {
      section: o.section,
      aiTopic: o.section === 'infra' ? o.aiTopic : undefined,
      regStatus: o.regStatus,
      why: 'override',
      flag: '',
    };
  let flag = '';
  if (/\b(UK|U\.K\.|Britain|British|London|Kuwait|Europe|European)\b/.test(text)) flag = 'non-US';
  switch (s.section) {
    case 'fintech':
    case 'companies': {
      const consumer = s.moneyTopic || s.consumerImpact > 0;
      const infra = hits(INFRA_RE, text);
      return {
        section: 'money',
        aiTopic: undefined,
        why: `${s.section} → money`,
        flag:
          flag ||
          (infra.length ? `infra terms (${infra.join('/')}): move to infra?` : '') ||
          (consumer ? '' : 'not consumer-focused? (kept; your call)'),
      };
    }
    case 'ai-tech': {
      const infra = hits(INFRA_RE, text);
      if (!infra.length) return { section: 'models', aiTopic: undefined, why: 'no infra term', flag };
      for (const [topic, terms] of TOPIC_TERMS) {
        const h = hits(matcher(terms), text);
        if (h.length)
          return {
            section: 'infra',
            aiTopic: topic,
            why: `infra: ${infra.join('/')}; ${topic}: ${h.join('/')}`,
            flag,
          };
      }
      return { section: 'infra', aiTopic: 'chips', why: `infra: ${infra.join('/')}`, flag };
    }
    case 'papers':
      return {
        section: 'papers',
        aiTopic: undefined,
        why: 'unchanged',
        flag:
          s.sourceName === 'Federal Reserve'
            ? 'governmental: move to regulation? (needs agency + regStatus)'
            : flag,
      };
    default:
      // Already migrated (infra/models) or unchanged sections: keep as is (idempotent).
      return {
        section: s.section,
        aiTopic: s.section === 'infra' ? s.aiTopic : undefined,
        why: 'unchanged',
        flag,
      };
  }
}

/** Applies a plan to a copy of the record: only `section` and `aiTopic` change; key order is kept. */
export function apply(s, p) {
  const out = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === 'aiTopic') continue;
    out[k] = k === 'section' ? p.section : v;
    if (k === 'section' && p.aiTopic) out.aiTopic = p.aiTopic;
  }
  if (p.regStatus) out.regStatus = p.regStatus;
  return out;
}

const csvCell = (v) => {
  const t = String(v ?? '');
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

function main() {
  const overrides = loadOverrides();
  const rows = [
    [
      'file',
      'slug',
      'sample',
      'old_section',
      'new_section',
      'old_aiTopic',
      'new_aiTopic',
      'why',
      'flag',
      'headline',
    ],
  ];
  const summary = {};
  for (const rel of FILES) {
    const data = readJson(rel);
    const next = data.map((s) => {
      const p = plan(s, overrides);
      const key = `${rel.split('/').pop()} ${s.sample ? 'sample' : 'real'}: ${s.section}${s.aiTopic ? `/${s.aiTopic}` : ''} → ${p.section}${p.aiTopic ? `/${p.aiTopic}` : ''}`;
      summary[key] = (summary[key] ?? 0) + 1;
      rows.push([
        rel,
        s.slug,
        s.sample ? 'yes' : '',
        s.section,
        p.section,
        s.aiTopic ?? '',
        p.aiTopic ?? '',
        p.why,
        p.flag,
        s.headline,
      ]);
      return apply(s, p);
    });
    // Safety: nothing but section/aiTopic (and an override's regStatus) may differ; no record added or dropped.
    if (next.length !== data.length) throw new Error(`${rel}: record count changed`);
    data.forEach((s, i) => {
      const keepReg = !overrides[s.slug]?.regStatus;
      const a = {
        ...s,
        section: undefined,
        aiTopic: undefined,
        regStatus: keepReg ? s.regStatus : undefined,
      };
      const b = {
        ...next[i],
        section: undefined,
        aiTopic: undefined,
        regStatus: keepReg ? next[i].regStatus : undefined,
      };
      if (JSON.stringify(a) !== JSON.stringify(b))
        throw new Error(`${rel}: ${s.slug} changed beyond section/aiTopic`);
    });
    if (!dryRun) fs.writeFileSync(path.join(ROOT, rel), JSON.stringify(next, null, 2) + '\n');
  }
  fs.mkdirSync(path.dirname(path.join(ROOT, CSV_OUT)), { recursive: true });
  fs.writeFileSync(path.join(ROOT, CSV_OUT), rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n');
  console.log(dryRun ? 'DRY RUN: nothing written except the CSV.' : `Applied to ${FILES.join(' and ')}.`);
  for (const [k, n] of Object.entries(summary).sort()) console.log(`  ${String(n).padStart(3)}  ${k}`);
  console.log(`Review: ${CSV_OUT} (${rows.length - 1} rows). Corrections go in ${OVERRIDES}.`);
}

main();
