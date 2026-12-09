import Link from 'next/link';

/** Title + [Methods | Tools] toggle. The toggle is two links (separate routes), so it needs no client JS. */
export function PlaybookHeader({ active }: { active: 'methods' | 'tools' }) {
  const tabs = [
    { id: 'methods', label: 'Methods', href: '/playbook' },
    { id: 'tools', label: 'Tools', href: '/playbook/tools' },
  ] as const;
  return (
    <div className="pt-12 pb-10 md:pt-16">
      <h1 className="md:text-page font-serif text-[44px] leading-[50px] font-medium tracking-[-0.01em]">
        Playbook
      </h1>
      <nav
        aria-label="Playbook"
        className="rounded-chip border-rule mt-6 inline-flex border bg-[#FAF9F5] p-1"
      >
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={t.href}
            aria-current={active === t.id ? 'page' : undefined}
            className={`rounded-[4px] px-4 py-1.5 text-[16px] ${
              active === t.id
                ? 'bg-paper text-ink font-semibold shadow-[inset_0_0_0_1px_var(--rule)]'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export const STATUS_DOT: Record<'standard' | 'emerging' | 'debated', string> = {
  standard: 'bg-ink',
  emerging: 'bg-gold',
  debated: 'bg-rust',
};

export function StatusDot({
  status,
  className = '',
}: {
  status: 'standard' | 'emerging' | 'debated';
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-2 shrink-0 rounded-full ${STATUS_DOT[status]} ${className}`}
    />
  );
}
