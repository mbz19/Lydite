import type { Metadata } from 'next';
import { PlaybookHeader } from '@/components/playbook/PlaybookHeader';
import { Container, SampleChip } from '@/components/ui';
import { CopyBlocks, copySlice } from '@/lib/copyRender';
import { SEGMENT_LABELS } from '@/lib/labels';
import { toolRows, type ToolRow } from '@/lib/playbook';
import { TIER_BG } from '@/lib/tier';

export const metadata: Metadata = {
  title: 'Playbook · Tools',
  description:
    'Consumer AI money tools scored out of 100 on reach, independent review and transparency. A tier is not a recommendation.',
};

/**
 * Tier badge; hover or keyboard focus shows the point breakdown (CSS only, no client JS).
 * The table scrolls sideways below `lg`, which clips overflow in both axes, so the last rows open upward.
 * Hidden with `display: none` (not `visibility`) so closed tooltips add no scrollable overflow.
 */
function TierBadge({ t, up }: { t: ToolRow; up: boolean }) {
  const id = `tier-${t.slug}`;
  return (
    <span className="group relative inline-block">
      <span
        tabIndex={0}
        aria-describedby={id}
        className="text-ink grid size-9 place-items-center rounded-[4px] font-serif text-[20px] font-semibold"
        style={{ background: TIER_BG[t.tier] }}
      >
        {t.tier}
        <span className="sr-only"> tier</span>
      </span>
      <span
        role="tooltip"
        id={id}
        className={`border-rule bg-paper text-ink-2 pointer-events-none absolute left-0 z-20 hidden w-64 rounded-[4px] border p-3 text-left text-[14px] leading-5 group-focus-within:block group-hover:block ${
          up ? 'bottom-full mb-2' : 'top-full mt-2'
        }`}
      >
        <span className="flex justify-between">
          <span>Reach</span>
          <span className="tnum text-ink font-mono">{t.points.reach}/40</span>
        </span>
        <span className="flex justify-between">
          <span>Independent review</span>
          <span className="tnum text-ink font-mono">{t.points.independent}/30</span>
        </span>
        <span className="flex justify-between">
          <span>Transparency</span>
          <span className="tnum text-ink font-mono">{t.points.transparency}/30</span>
        </span>
        <span className="border-rule text-ink mt-1.5 flex justify-between border-t pt-1.5 font-semibold">
          <span>Total</span>
          <span className="tnum font-mono">{t.total}/100</span>
        </span>
        <span className="text-ink-3 mt-1.5 block text-[13px]">
          {t.regulatedProvider ? 'Regulated provider' : 'Not a regulated provider'}
          {t.capped && ': capped at A'}
        </span>
      </span>
    </span>
  );
}

export default function ToolsPage() {
  const rows = toolRows();
  return (
    <Container>
      <PlaybookHeader active="tools" />

      <section
        aria-labelledby="rubric"
        className="border-rule mb-12 grid gap-6 rounded-[4px] border p-6 md:grid-cols-12 md:p-8"
      >
        <h2 id="rubric" className="font-serif text-[28px] leading-[34px] font-medium md:col-span-4">
          How tools are scored
        </h2>
        <CopyBlocks body={copySlice('8.4', '**Tools.**')} className="md:col-span-8" />
      </section>

      <div data-pagefind-body className="overflow-x-auto lg:overflow-visible">
        <table className="text-table w-full min-w-[820px] border-collapse">
          <caption className="sr-only">Consumer AI money tools by tier</caption>
          <thead className="border-ink border-b">
            <tr className="text-ink-2 text-left">
              <th scope="col" className="py-3 pr-3 font-medium">
                Tier
              </th>
              <th scope="col" className="bg-paper sticky left-0 px-3 py-3 font-medium">
                Tool
              </th>
              <th scope="col" className="px-3 py-3 font-medium">
                What it does
              </th>
              <th scope="col" className="px-3 py-3 font-medium">
                Segment
              </th>
              <th scope="col" className="px-3 py-3 text-right font-medium">
                Points
              </th>
              <th scope="col" className="px-3 py-3 font-medium">
                Last checked
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t, i) => (
              <tr key={t.slug} className="border-rule border-b align-middle">
                <td className="py-3.5 pr-3">
                  <TierBadge t={t} up={i >= Math.max(2, rows.length - 3)} />
                </td>
                <th scope="row" className="bg-paper sticky left-0 px-3 py-3.5 text-left font-semibold">
                  {t.name}
                  {t.sample && <SampleChip className="ml-2 align-middle" />}
                </th>
                <td className="text-ink-2 px-3 py-3.5">{t.does}</td>
                <td className="px-3 py-3.5">
                  <span className="border-rule text-ink-2 rounded-[4px] border px-2 py-0.5 text-[13px] whitespace-nowrap">
                    {SEGMENT_LABELS[t.segment]}
                  </span>
                </td>
                <td className="tnum px-3 py-3.5 text-right font-mono">{t.total}</td>
                <td className="tnum text-ink-3 px-3 py-3.5 font-mono text-[14px] whitespace-nowrap">
                  <time dateTime={t.lastChecked}>{t.lastCheckedLabel}</time>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Container>
  );
}
