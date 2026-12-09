'use client';

export interface ChipOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

/** Segmented filter chips with counts. Buttons with aria-pressed; keyboard operable by default. */
export function ChipBar<T extends string>({
  options,
  value,
  onChange,
  label,
  className = '',
}: {
  options: ChipOption<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 py-1 ${className}`}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="chip shrink-0"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {typeof o.count === 'number' && <span className="count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function LoadMore({ onClick, label = 'Load more' }: { onClick: () => void; label?: string }) {
  return (
    <div className="mt-6 flex justify-center">
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={label}
        className="border-rule text-ink-2 hover:border-ink hover:text-ink grid size-10 place-items-center rounded-[4px] border text-[22px] leading-none"
      >
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
