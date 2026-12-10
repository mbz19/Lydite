import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { CompanySchema, DealSchema, MethodSchema, StorySchema, ToolSchema } from '@/lib/schema';
import { mergeCompanies } from '@/lib/merge';
import { checkAll, type Dataset, type NewsMode } from '@/lib/invariants';
import { TOPIC_IDS } from '@/content/topics';

export const FIXTURES = path.join(__dirname, 'fixtures');
export const readFixture = (name: string) => JSON.parse(fs.readFileSync(path.join(FIXTURES, name), 'utf8'));

type Rec = Record<string, unknown>;
/** Merge patch items into base items matched by slug/id; a null value deletes the field. */
function applyPatch(base: Rec[], patch: Rec[] = []): Rec[] {
  return base.map((item) => {
    const p = patch.find((x) => (x.slug ?? x.id) === (item.slug ?? item.id));
    if (!p) return item;
    const out: Rec = { ...item, ...p };
    for (const [k, v] of Object.entries(p)) if (v === null) delete out[k];
    return out;
  });
}

export function buildDataset(fixture?: { patch?: Record<string, Rec[]>; addCompanies?: Rec[] }) {
  const base = readFixture('base.json');
  const patch = fixture?.patch ?? {};
  const stories = z.array(StorySchema).parse(applyPatch(base.stories, patch.stories));
  const deals = z.array(DealSchema).parse(applyPatch(base.deals, patch.deals));
  const rawCompanies = z
    .array(CompanySchema)
    .parse([...applyPatch(base.companies, patch.companies), ...(fixture?.addCompanies ?? [])]);
  const methods = z.array(MethodSchema).parse(base.methods);
  const tools = z.array(ToolSchema).parse(applyPatch(base.tools, patch.tools));
  const merged = mergeCompanies(rawCompanies, []);
  const dataset: Dataset = {
    stories,
    deals,
    rawCompanies,
    companies: merged.companies,
    methods,
    tools,
    launches: [],
    xposts: [],
    sharedLinks: [],
    alerts: [],
  };
  return { dataset, mergeErrors: merged.errors };
}

export function runInvariants(fixture?: Parameters<typeof buildDataset>[0], mode: NewsMode = 'headline') {
  const { dataset, mergeErrors } = buildDataset(fixture);
  return checkAll(dataset, {
    humanReview: true,
    mode,
    excluded: JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'content', 'excluded-domains.json'), 'utf8'),
    ),
    mergeErrors,
    topicIds: TOPIC_IDS,
  });
}
