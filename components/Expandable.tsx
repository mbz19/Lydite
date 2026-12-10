'use client';

import { useId, useState, type ReactNode } from 'react';

/**
 * A row with a "+" button that expands an inline panel (summary, labels, source link).
 * `head` stays visible; `panel` renders below it when open.
 */
export function Expandable({
  head,
  panel,
  label,
  className = '',
}: {
  head: ReactNode;
  panel: ReactNode;
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={className}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">{head}</div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          aria-label={`${open ? 'Hide' : 'Show'} details: ${label}`}
          onClick={() => setOpen((o) => !o)}
          className="text-ink-3 hover:bg-wash hover:text-ink -mt-0.5 -mr-1.5 grid size-8 shrink-0 place-items-center rounded-[4px] text-[22px] leading-none"
        >
          <span aria-hidden="true" className={`transition-transform ${open ? 'rotate-45' : ''}`}>
            +
          </span>
        </button>
      </div>
      <div id={id} hidden={!open}>
        {panel}
      </div>
    </div>
  );
}
