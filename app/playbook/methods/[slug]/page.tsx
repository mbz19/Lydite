import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StatusDot } from '@/components/playbook/PlaybookHeader';
import { Container, SampleChip, SectionTag } from '@/components/ui';
import { getMethod, getMethods } from '@/lib/data';
import { METHOD_STATUS_LABELS, STAGE_LABELS } from '@/lib/labels';
import { storiesForMethod } from '@/lib/playbook';

export const dynamicParams = false;

export function generateStaticParams() {
  return getMethods().map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const m = getMethod(slug);
  return m
    ? { title: m.name, description: m.definition, alternates: { canonical: `/playbook/methods/${m.slug}` } }
    : {};
}

export default async function MethodPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const m = getMethod(slug);
  if (!m) notFound();
  const stage = STAGE_LABELS[m.stage];
  const stories = storiesForMethod(m.slug);
  const paras = m.body.split(/\n\s*\n/).filter(Boolean);

  return (
    <Container>
      <article data-pagefind-body className="mx-auto max-w-[760px] pt-12 md:pt-16">
        <p className="text-meta text-ink-3">
          <Link href="/playbook" className="hover:text-gold-ink">
            Playbook
          </Link>{' '}
          / {stage.title}
        </p>
        <h1 className="mt-3 font-serif text-[40px] leading-[46px] font-medium tracking-[-0.01em] md:text-[52px] md:leading-[58px]">
          {m.name}
        </h1>
        <p className="text-ink-2 mt-3 flex items-center gap-2 text-[15px]">
          <StatusDot status={m.status} />
          <span>
            <span className="text-ink font-semibold">{METHOD_STATUS_LABELS[m.status]}</span> · {stage.title}:{' '}
            {stage.blurb}
          </span>
        </p>

        <p className="mt-8 font-serif text-[24px] leading-[34px]">{m.definition}</p>

        <section aria-labelledby="how" className="mt-10">
          <h2 id="how" className="border-ink border-b-2 pb-2 text-[17px] font-semibold">
            How it works
          </h2>
          <div className="prose-lydite mt-4">
            {paras.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </section>

        {m.status === 'debated' && m.debate && (
          <section aria-labelledby="debate" className="border-rust mt-10 border-l-[3px] pl-5">
            <h2 id="debate" className="text-rust text-[17px] font-semibold">
              Why it&rsquo;s debated
            </h2>
            <p className="mt-2 text-[17px] leading-[28px]">{m.debate}</p>
          </section>
        )}

        <section aria-labelledby="regulators" className="mt-10">
          <h2 id="regulators" className="border-ink border-b-2 pb-2 text-[17px] font-semibold">
            Regulators involved
          </h2>
          {m.regulators.length ? (
            <ul className="mt-4 flex flex-wrap gap-2">
              {m.regulators.map((r) => (
                <li key={r} className="border-rule rounded-[4px] border px-2.5 py-1 text-[15px]">
                  {r}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-3 mt-4">None listed yet.</p>
          )}
        </section>

        <section aria-labelledby="related" className="mt-12">
          <h2 id="related" className="border-ink border-b-2 pb-2 text-[17px] font-semibold">
            Related stories
          </h2>
          {stories.length ? (
            <ul>
              {stories.map((s) => (
                <li key={s.slug} className="border-rule border-b py-3">
                  <SectionTag section={s.section} />
                  <p className="mt-0.5 font-serif text-[19px] leading-7">
                    <Link href={`/news/${s.slug}`} className="hover:text-gold-ink">
                      {s.headline}
                    </Link>
                  </p>
                  <p className="text-meta text-ink-3 flex items-center gap-2">
                    {s.sourceName} · {s.date} {s.sample && <SampleChip />}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-3 py-4">No stories tagged with this method yet.</p>
          )}
        </section>
      </article>
    </Container>
  );
}
