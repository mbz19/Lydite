import type { SharedLink, XPost } from '@/lib/schema';
import { formatDateShort, formatShortET } from '@/lib/dates';
import { initials } from '@/lib/news';
import { InitialsAvatar, SampleChip, SectionHeader, SourceIcon } from '../ui';

/** On X (§5.2). Rendered in production only when config.x.enabled; in dev it shows SAMPLE data for review. */
export function OnXSection({
  posts,
  links,
  enabled,
}: {
  posts: XPost[];
  links: SharedLink[];
  enabled: boolean;
}) {
  return (
    <section aria-labelledby="sec-onx">
      <SectionHeader id="sec-onx" title="On X" href="/news/on-x" linkLabel="On X" />
      {!enabled && (
        <p className="border-rule bg-wash text-meta text-ink-2 mb-4 rounded-[4px] border border-dashed px-3 py-2">
          Dev preview: On X is off (<code className="font-mono">x.enabled = false</code>), so this section is
          hidden in production builds. Everything here is SAMPLE data.
        </p>
      )}
      <div className="grid gap-10 md:grid-cols-12">
        <div className="md:col-span-4">
          <h3 className="border-rule border-b pb-2 text-[15px] font-semibold">Today&rsquo;s Most Shared</h3>
          <ol>
            {links.slice(0, 5).map((l) => (
              <li key={l.url} className="border-rule flex gap-3 border-b py-3">
                <SourceIcon name={l.domain} />
                <div className="min-w-0">
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-gold-ink text-[15px] leading-[22px] font-medium"
                  >
                    {l.title}
                  </a>
                  <p className="text-meta text-ink-3 mt-0.5 flex items-center gap-2">
                    {l.domain} · {formatDateShort(l.date)} {l.sample && <SampleChip />}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="md:col-span-8">
          <h3 className="border-rule border-b pb-2 text-[15px] font-semibold">Latest Posts</h3>
          <ul className="grid gap-x-8 sm:grid-cols-2">
            {posts.slice(0, 6).map((p) => (
              <li key={p.id} className="border-rule flex gap-3 border-b py-4">
                <InitialsAvatar text={initials(p.name.replace(/\(sample\)/i, ''))} />
                <div className="min-w-0">
                  <p className="text-[14px] leading-5">
                    <span className="font-semibold">{p.name}</span>{' '}
                    <span className="text-ink-3">
                      @{p.handle} · {formatShortET(p.postedAt)}
                    </span>
                  </p>
                  <p className="text-ink-3 truncate text-[13px] leading-5">{p.role}</p>
                  <p className="mt-1.5 font-serif text-[16px] leading-6">
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="hover:text-gold-ink">
                      {p.summary}
                    </a>
                  </p>
                  {p.sample && <SampleChip className="mt-1.5" />}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
