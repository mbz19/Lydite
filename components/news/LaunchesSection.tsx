import Link from 'next/link';
import type { Launch } from '@/lib/schema';
import { LAUNCH_TYPE_LABELS } from '@/lib/labels';
import { formatDateShort } from '@/lib/dates';
import type { CompanyBrief } from '@/lib/news';
import { InitialsTile, SampleChip, SectionHeader } from '../ui';

export function LaunchesSection({
  launches,
  companies,
}: {
  launches: Launch[];
  companies: Record<string, CompanyBrief>;
}) {
  return (
    <section aria-labelledby="sec-launches">
      <SectionHeader id="sec-launches" title="Launches" href="/playbook/tools" linkLabel="Playbook · Tools" />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {launches.slice(0, 4).map((l) => {
          const co = companies[l.companySlug];
          return (
            <li key={l.slug} className="border-rule flex flex-col rounded-[4px] border p-4">
              <p className="text-meta text-ink-3 flex items-center gap-2">
                <span>
                  {LAUNCH_TYPE_LABELS[l.type]} · {formatDateShort(l.date)}
                </span>
                {l.sample && <SampleChip />}
              </p>
              <h3 className="mt-2 text-[16px] leading-[22px] font-semibold">
                <a
                  href={l.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-gold-ink"
                >
                  {l.headline}
                </a>
              </h3>
              {co && (
                <p className="text-meta text-ink-2 mt-auto flex items-center gap-2 pt-4">
                  <InitialsTile text={co.initials} size={22} />
                  <Link href={`/directory/${co.slug}`} className="hover:text-gold-ink">
                    {co.name}
                  </Link>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
