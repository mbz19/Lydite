'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { withBase } from '@/lib/basePath';

interface PagefindResultData {
  url: string;
  excerpt: string;
  meta: { title?: string };
}
interface Pagefind {
  init?: () => Promise<void>;
  search: (q: string) => Promise<{ results: { id: string; data: () => Promise<PagefindResultData> }[] }>;
}

let pagefindPromise: Promise<Pagefind | null> | null = null;

/** Loads /pagefind/pagefind.js at runtime. It only exists in the built site (`pnpm build`). */
function loadPagefind(): Promise<Pagefind | null> {
  if (!pagefindPromise) {
    const url = withBase('/pagefind/pagefind.js');
    // A runtime import the bundler must not try to resolve.
    const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<Pagefind>;
    pagefindPromise = dynamicImport(url)
      .then(async (pf) => {
        await pf.init?.();
        return pf;
      })
      .catch(() => null);
  }
  return pagefindPromise;
}

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'results'; items: PagefindResultData[] };

export function SearchBox({ mobile = false }: { mobile?: boolean }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({ kind: 'idle' });
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  function runSearch(value: string) {
    const term = value.trim();
    if (timer.current) clearTimeout(timer.current);
    const id = ++seq.current;
    if (!term) {
      setState({ kind: 'idle' });
      return;
    }
    setState((s) => (s.kind === 'results' ? s : { kind: 'loading' }));
    timer.current = setTimeout(async () => {
      const pf = await loadPagefind();
      if (id !== seq.current) return;
      if (!pf) return setState({ kind: 'unavailable' });
      const res = await pf.search(term);
      const items = await Promise.all(res.results.slice(0, 8).map((r) => r.data()));
      if (id === seq.current) setState({ kind: 'results', items });
    }, 120);
  }

  return (
    <div ref={wrapRef} className={`relative ${mobile ? 'w-full' : 'w-56 lg:w-64'}`}>
      <form role="search" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor={`${panelId}-q`} className="sr-only">
          Search Lydite
        </label>
        <input
          id={`${panelId}-q`}
          type="search"
          value={q}
          placeholder="Search"
          autoComplete="off"
          aria-controls={panelId}
          onFocus={() => {
            setOpen(true);
            void loadPagefind();
          }}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            runSearch(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
          className="border-rule placeholder:text-ink-3 h-9 w-full rounded-[4px] border bg-[#FAF9F5] px-3 text-[15px]"
        />
      </form>
      {open && q.trim() && (
        <div
          id={panelId}
          role="region"
          aria-live="polite"
          aria-label="Search results"
          className={`pf-results border-rule bg-paper z-50 mt-1 max-h-[70vh] overflow-y-auto rounded-[4px] border p-2 ${
            mobile ? 'relative' : 'absolute right-0 w-[min(32rem,90vw)]'
          }`}
        >
          {state.kind === 'loading' && <p className="text-meta text-ink-3 px-2 py-2">Searching…</p>}
          {state.kind === 'unavailable' && (
            <p className="text-meta text-ink-3 px-2 py-2">Search works in the built site.</p>
          )}
          {state.kind === 'results' && state.items.length === 0 && (
            <p className="text-meta text-ink-3 px-2 py-2">No results for “{q.trim()}”.</p>
          )}
          {state.kind === 'results' && state.items.length > 0 && (
            <ul>
              {state.items.map((r) => (
                <li key={r.url} className="border-rule border-b last:border-0">
                  <a
                    href={withBase(r.url.replace(/\.html$/, '').replace(/\/index$/, '/'))}
                    className="hover:bg-wash block rounded-[2px] px-2 py-2.5"
                  >
                    <span className="block font-serif text-[17px] leading-6">{r.meta.title ?? r.url}</span>
                    <span
                      className="text-ink-2 mt-0.5 block text-[14px] leading-5"
                      // Pagefind excerpts are escaped text with <mark> highlights.
                      dangerouslySetInnerHTML={{ __html: r.excerpt }}
                    />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
