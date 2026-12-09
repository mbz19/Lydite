/** The streak on the touchstone: an ink square with one gold diagonal. */
export function LogoMark({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect width="18" height="18" rx="2" fill="var(--ink, #14120E)" />
      <line
        x1="3.6"
        y1="14.4"
        x2="11.2"
        y2="6.8"
        stroke="var(--gold, #E3B21B)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ''}`}>
      <LogoMark />
      <span className="text-ink font-serif text-[24px] leading-none font-semibold tracking-[-0.01em]">
        Lydite
      </span>
    </span>
  );
}
