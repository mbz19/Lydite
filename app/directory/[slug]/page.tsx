import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { Container, InitialsTile, SampleChip, SectionTag } from '@/components/ui';
import { getCompanies, getCompany, getStories } from '@/lib/data';
import { formatDateMedium, formatShortET } from '@/lib/dates';
import {
  dealsForCompany,
  edgarCompanyUrl,
  filingLinks,
  foundedCell,
  fundingCell,
  hqCell,
  hqFootnote,
  isBank,
  lastRoundCell,
  listingCell,
  partnersCell,
  statusCell,
  toDealRow,
  ycFootnote,
  type Cell,
} from '@/lib/directory';
import {
  AUDIENCE_LABELS,
  COMPANY_SOURCE_LABELS,
  CONSUMER_FACING_LABELS,
  INFRA_CATEGORY_LABELS,
  SEGMENT_LABELS,
} from '@/lib/labels';
import { disclosuresFor, initials, toCard } from '@/lib/news';
import { StoryLink } from '@/components/news/StoryBits';
import type { Company } from '@/lib/schema';

export const dynamicParams = false;

export function generateStaticParams() {
  return getCompanies().map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const c = getCompany(slug);
  if (!c) return {};
  const description =
    c.description ?? c.oneLiner ?? `${c.name} in the Lydite Directory: sourced figures, deals and stories.`;
  return { title: c.name, description, alternates: { canonical: `/directory/${c.slug}` } };
}

/** A figure on the profile: value + footnote link to the list below, or the right empty state. */
function Figure({ cell }: { cell: Cell }) {
  if (cell.status === 'undisclosed')
    return (
      <span className="text-ink-3" title={cell.title}>
        Not public <span className="text-[13px]">({cell.title})</span>
      </span>
    );
  if (cell.status === 'unsourced') return <span className="text-ink-3 italic">Not yet sourced</span>;
  if (cell.status === 'na') return <span className="text-ink-3">{cell.text}</span>;
  return (
    <span>
      {cell.text}
      {cell.fn && <FnRef n={cell.fn.n} />}
      {cell.sub && <span className="text-ink-3 block text-[14px]">{cell.sub}</span>}
    </span>
  );
}

function FnRef({ n }: { n: number }) {
  return (
    <sup className="ml-0.5">
      <a
        href={`#fn-${n}`}
        id={`ref-${n}`}
        className="text-gold-ink font-mono text-[11px] hover:underline"
        aria-label={`Footnote ${n}`}
      >
        [{n}]
      </a>
    </sup>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <tr className="border-rule border-b align-top">
      <th scope="row" className="text-ink-2 w-44 py-3 pr-4 text-left text-[15px] font-medium md:w-56">
        {label}
      </th>
      <td className="py-3 text-[16px] leading-6">{children}</td>
    </tr>
  );
}

function Lead({ c }: { c: Company }) {
  if (c.description) return <p className="text-ink text-[18px] leading-[30px]">{c.description}</p>;
  if (c.oneLiner) {
    const yc = ycFootnote(c);
    return (
      <p className="text-[18px] leading-[30px]">
        <span className="text-gold-ink mr-2 text-[12px] font-semibold tracking-[0.08em] uppercase">
          In its words
        </span>
        &ldquo;{c.oneLiner}&rdquo;
        {yc && <FnRef n={yc.n} />}
      </p>
    );
  }
  if (c.group)
    return <p className="text-ink-2 text-[18px] leading-[30px]">On the Lydite watchlist: {c.group}.</p>;
  return <p className="text-ink-3 text-[18px] leading-[30px] italic">Description not yet sourced.</p>;
}

/** AI-infrastructure facts (pivot Phase 5): status, listing, former names and SEC filing links, each footnoted. */
function InfraFacts({ c }: { c: Company }) {
  const status = statusCell(c);
  const listing = listingCell(c);
  const links = filingLinks(c);
  return (
    <>
      <Row label="Status">
        {c.status === 'subsidiary' && c.parent?.slug ? (
          <span>
            Subsidiary of{' '}
            <Link href={`/directory/${c.parent.slug}`} className="text-gold-ink hover:underline">
              {c.parent.name}
            </Link>
            {status.fn && <FnRef n={status.fn.n} />}
          </span>
        ) : (
          <Figure cell={status} />
        )}
        {c.ownership && <span className="text-ink-2 block text-[15px]">{c.ownership}</span>}
      </Row>
      {c.status === 'public' && (
        <Row label="Listing">
          <Figure cell={listing} />
        </Row>
      )}
      {c.formerNames && c.formerNames.length > 0 && (
        <Row label="Formerly">
          {c.formerNames.join(', ')}
          {c.nameFootnote && <FnRef n={c.nameFootnote} />}
        </Row>
      )}
      <Row label="SEC filings">
        {links.length ? (
          <ul className="space-y-1">
            {links.map((l) => (
              <li key={l.form}>
                <a
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-gold-ink hover:underline"
                >
                  {l.label} ↗
                </a>
              </li>
            ))}
            {c.edgarName && c.edgarName.toLowerCase() !== c.name.toLowerCase() && (
              <li className="text-ink-3 text-[14px]">
                Files as {c.edgarName}
                {c.edgarFootnote && <FnRef n={c.edgarFootnote} />}
              </li>
            )}
          </ul>
        ) : c.pastFilings && c.cik ? (
          <a
            href={edgarCompanyUrl(c.cik)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-gold-ink hover:underline"
          >
            Past filings on EDGAR ↗
          </a>
        ) : (
          <span className="text-ink-3">
            {c.status === 'public' ? 'Not an SEC filer' : 'No SEC filings linked'}
          </span>
        )}
      </Row>
      {c.supplementalUrl && (
        <Row label="Supplemental package">
          <a
            href={c.supplementalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-gold-ink hover:underline"
          >
            Quarterly supplemental (investor relations) ↗
          </a>
        </Row>
      )}
    </>
  );
}

export default async function CompanyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = getCompany(slug);
  if (!c) notFound();
  const bank = isBank(c);
  const yc = ycFootnote(c);
  const disclosures = disclosuresFor([c.slug]);
  const slugs = new Set([c.slug, ...(c.aliases ?? [])]);
  const stories = getStories()
    .filter((s) => s.companies.some((x) => slugs.has(x)))
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const deals = dealsForCompany(c).map(toDealRow);
  const sources = c.sources ?? (c.source ? [c.source] : []);

  return (
    <Container>
      <article data-pagefind-body className="mx-auto max-w-[860px] pt-12 md:pt-16">
        <p className="text-meta text-ink-3">
          <Link href="/directory" className="hover:text-gold-ink">
            Directory
          </Link>{' '}
          /
        </p>
        <div className="mt-3 flex items-start gap-4">
          <InitialsTile text={initials(c.name)} size={56} />
          <div className="min-w-0">
            {c.pinned && (
              <p className="text-gold-ink text-[11px] font-semibold tracking-[0.08em] uppercase">
                From Lydite
              </p>
            )}
            <h1 className="font-serif text-[40px] leading-[46px] font-medium tracking-[-0.01em] md:text-[52px] md:leading-[58px]">
              {c.name}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-1.5">
              {c.category && (
                <span className="border-rule text-ink-2 rounded-[4px] border px-2 py-0.5 text-[13px]">
                  {INFRA_CATEGORY_LABELS[c.category]}
                </span>
              )}
              {c.segment.map((s) => (
                <span key={s} className="border-rule text-ink-2 rounded-[4px] border px-2 py-0.5 text-[13px]">
                  {SEGMENT_LABELS[s]}
                  {c.segmentAuto && (
                    <span
                      className="text-ink-3 ml-1 text-[11px]"
                      title="Assigned automatically from keywords"
                    >
                      auto
                    </span>
                  )}
                </span>
              ))}
              {c.sample && <SampleChip />}
            </p>
          </div>
        </div>

        {disclosures.map((d) => (
          <p
            key={d}
            className="border-rule bg-wash mt-6 rounded-[4px] border px-4 py-3 text-[15px] leading-6"
          >
            <span className="font-semibold">Disclosure: </span>
            {d}
          </p>
        ))}

        <div className="mt-6 max-w-[68ch]">
          <Lead c={c} />
        </div>

        <section aria-labelledby="facts" className="mt-10">
          <h2 id="facts" className="border-ink border-b-2 pb-2 text-[17px] font-semibold">
            Facts
          </h2>
          <table className="w-full border-collapse">
            <tbody>
              {c.category && <InfraFacts c={c} />}
              {c.category && c.status === 'public' ? null : bank ? (
                <>
                  <Row label="Total assets">
                    <Figure cell={fundingCell(c)} />
                  </Row>
                  <Row label="Fed large-bank rank">
                    <Figure cell={lastRoundCell(c)} />
                  </Row>
                  {c.holdingCompany && <Row label="Holding company">{c.holdingCompany}</Row>}
                  {c.charter && <Row label="Charter">{c.charter}</Row>}
                  {c.consumerFacing && (
                    <Row label="Consumer-facing">
                      {CONSUMER_FACING_LABELS[c.consumerFacing]}{' '}
                      <span className="text-ink-3 text-[14px]">(Lydite&rsquo;s classification)</span>
                    </Row>
                  )}
                </>
              ) : (
                <>
                  <Row label="Funding (total raised)">
                    <Figure cell={fundingCell(c)} />
                  </Row>
                  <Row label="Last round">
                    <Figure cell={lastRoundCell(c, { ycFallback: false })} />
                  </Row>
                </>
              )}
              <Row label="Named partners/customers">
                {c.partners.length ? (
                  <ul>
                    {c.partners.map((p) => (
                      <li key={p.name}>
                        {p.name}
                        <FnRef n={p.footnote} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Figure cell={partnersCell(c)} />
                )}
              </Row>
              <Row label="HQ">
                <Figure cell={{ ...hqCell(c), fn: hqFootnote(c) }} />
              </Row>
              <Row label="Founded">
                <Figure cell={foundedCell(c)} />
              </Row>
              {c.ycBatch && (
                <Row label="Y Combinator batch">
                  {c.ycBatch}
                  {yc && <FnRef n={yc.n} />}
                </Row>
              )}
              {typeof c.teamSize === 'number' && (
                <Row label="Team size (YC listing)">
                  {c.teamSize.toLocaleString('en-US')}
                  {yc && <FnRef n={yc.n} />}
                </Row>
              )}
              {c.audience && <Row label="Audience">{AUDIENCE_LABELS[c.audience]}</Row>}
              {typeof c.aiNative === 'boolean' && <Row label="AI-native">{c.aiNative ? 'Yes' : 'No'}</Row>}
              {c.ticker && !c.category && <Row label="Ticker">{c.ticker}</Row>}
              {c.website && (
                <Row label="Website">
                  <a
                    href={c.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-gold-ink hover:underline"
                  >
                    {c.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                  </a>
                </Row>
              )}
              {c.products && c.products.length > 0 && <Row label="Products">{c.products.join(', ')}</Row>}
              {c.watchFor && c.watchFor.length > 0 && (
                <Row label="What we watch for">{c.watchFor.join(', ')}</Row>
              )}
              <Row label="Data from">
                {sources
                  .map((s) => COMPANY_SOURCE_LABELS[s as keyof typeof COMPANY_SOURCE_LABELS] ?? s)
                  .join(' + ')}
              </Row>
            </tbody>
          </table>
          <p className="text-ink-2 mt-4 text-[15px]">
            {c.lastChecked ? (
              <>
                Last checked: <time dateTime={c.lastChecked}>{formatDateMedium(c.lastChecked)}</time>
              </>
            ) : (
              <span className="text-ink-3">Not yet checked</span>
            )}
          </p>
          {c.unconfirmed.length > 0 && (
            <p className="text-ink-2 mt-2 text-[15px]">
              <span className="font-medium">Couldn&rsquo;t confirm:</span> {c.unconfirmed.join('; ')}
            </p>
          )}
        </section>

        {c.footnotes.length > 0 && (
          <section aria-labelledby="sources" className="mt-10">
            <h2 id="sources" className="border-rule border-b pb-2 text-[15px] font-semibold">
              Sources
            </h2>
            <ol className="text-ink-2 mt-3 space-y-2 text-[14px] leading-[22px]">
              {c.footnotes.map((f) => (
                <li key={f.n} id={`fn-${f.n}`} className="target:bg-wash flex gap-2">
                  <span className="tnum text-gold-ink w-7 shrink-0 font-mono">[{f.n}]</span>
                  <span>
                    <a
                      href={f.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="decoration-rule hover:text-gold-ink underline underline-offset-2"
                    >
                      {f.title}
                    </a>{' '}
                    <span className="text-ink-3">· accessed {formatDateMedium(f.accessed)}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section aria-labelledby="deals" className="mt-12">
          <h2 id="deals" className="border-ink border-b-2 pb-2 text-[17px] font-semibold">
            Deals
          </h2>
          {deals.length ? (
            <ul>
              {deals.map((d) => (
                <li
                  key={d.id}
                  className="border-rule flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b py-3"
                >
                  <span className="tnum text-ink-3 w-28 font-mono text-[14px]">{d.dateLabel}</span>
                  <span className="font-medium">{d.typeLabel}</span>
                  <a
                    href={d.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-ink-2 hover:text-gold-ink"
                  >
                    {d.round}
                  </a>
                  <span className="tnum font-mono text-[14px]">
                    {d.amount.status === 'sourced' ? d.amount.text : ''}
                  </span>
                  <span className="text-ink-3 text-[13px]">{d.status}</span>
                  {d.sample && <SampleChip />}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-3 py-4">No deals recorded yet.</p>
          )}
        </section>

        <section data-pagefind-ignore="all" aria-labelledby="stories" className="mt-12">
          <h2 id="stories" className="border-ink border-b-2 pb-2 text-[17px] font-semibold">
            Stories
          </h2>
          {stories.length ? (
            <ul>
              {stories.map((s) => (
                <li key={s.slug} className="border-rule border-b py-3">
                  <SectionTag section={s.section} />
                  <p className="mt-0.5 font-serif text-[19px] leading-7">
                    <StoryLink s={toCard(s)} />
                  </p>
                  <p className="text-meta text-ink-3 flex items-center gap-2">
                    {s.sourceName} · {formatShortET(s.publishedAt)} {s.sample && <SampleChip />}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-3 py-4">No stories yet.</p>
          )}
        </section>
      </article>
    </Container>
  );
}
