'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StoryCard } from '@/lib/news';
import { SampleChip, SourceIcon } from '../ui';

/** Horizontal scroll-snap carousel with arrow buttons and keyboard support (§5.2). */
export function RestOfToday({ items }: { items: StoryCard[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const update = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 2);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const raf = requestAnimationFrame(update);
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [update]);

  function page(dir: 1 | -1) {
    const el = track.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: 'smooth' });
  }

  if (!items.length) return null;

  return (
    <section aria-labelledby="rest-of-today" className="border-ink border-t-2 pt-4">
      <div className="flex items-center justify-between">
        <h2 id="rest-of-today" className="text-[17px] font-semibold">
          Rest of Today
        </h2>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => page(-1)}
            disabled={atStart}
            aria-label="Previous stories"
            aria-controls="rest-track"
            className="border-rule text-ink-2 hover:border-ink hover:text-ink grid size-9 place-items-center rounded-[4px] border disabled:opacity-40"
          >
            <span aria-hidden="true">←</span>
          </button>
          <button
            type="button"
            onClick={() => page(1)}
            disabled={atEnd}
            aria-label="Next stories"
            aria-controls="rest-track"
            className="border-rule text-ink-2 hover:border-ink hover:text-ink grid size-9 place-items-center rounded-[4px] border disabled:opacity-40"
          >
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
      <ul
        id="rest-track"
        ref={track}
        tabIndex={0}
        aria-label="Rest of today's stories. Use the left and right arrow keys to scroll."
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            page(1);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            page(-1);
          }
        }}
        className="no-scrollbar mt-4 flex snap-x snap-mandatory overflow-x-auto scroll-smooth"
      >
        {items.map((s) => (
          <li
            key={s.slug}
            className="border-rule w-[78%] shrink-0 snap-start border-l px-5 first:border-l-0 first:pl-0 sm:w-[45%] md:w-1/3 lg:w-1/4"
          >
            <p className="flex items-center gap-2">
              <time dateTime={s.publishedAt} className="tnum text-gold-ink font-mono text-[14px] font-medium">
                {s.time}
              </time>
              <SourceIcon name={s.sourceName} />
              {s.sample && <SampleChip />}
            </p>
            <h3 className="mt-2 font-serif text-[20px] leading-7">
              <Link href={`/news/${s.slug}`} className="hover:text-gold-ink">
                {s.headline}
              </Link>
            </h3>
          </li>
        ))}
      </ul>
    </section>
  );
}
