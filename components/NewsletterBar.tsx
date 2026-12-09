'use client';

import { useState } from 'react';
import { siteConfig } from '@/site.config';

/** Set once someone subscribes from the bar. (The old dismiss key, `lydite:nlbar`, is ignored.) */
export const NLBAR_KEY = 'lydite:subscribed';

/**
 * Newsletter bar (§5.1, changed by Merik on 2026-12-08). It's permanent: there's no dismiss
 * button, and it hides only after the visitor subscribes from it. An inline <head> script sets
 * html[data-nlbar="hidden"] before first paint for subscribers, so it never causes a layout shift.
 */
export function NewsletterBar() {
  const [edition, setEdition] = useState<'daily' | 'weekly'>('daily');
  const [subscribed, setSubscribed] = useState(false);
  const action = `https://buttondown.com/api/emails/embed-subscribe/${siteConfig.buttondown.username}`;

  // Runs only after the browser's own validation passes (required, type=email). The form still
  // posts to Buttondown in a new tab; we remember the signup and thank them for this page view.
  function onSubmit() {
    try {
      localStorage.setItem(NLBAR_KEY, '1');
    } catch {
      /* private mode: the bar comes back on the next page view */
    }
    // Defer so the native submission goes out before React swaps the form for the thank-you line.
    setTimeout(() => setSubscribed(true), 0);
  }

  if (subscribed) {
    return (
      <aside className="nlbar border-rule bg-wash border-b" aria-label="Newsletter signup">
        <p role="status" className="mx-auto max-w-[1248px] px-6 py-3.5 text-[15px] leading-5">
          <span className="font-medium">
            Thanks for subscribing to The Lydite {edition === 'daily' ? 'Daily' : 'Weekly'}.
          </span>{' '}
          <span className="text-ink-2">Check your inbox to confirm.</span>
        </p>
      </aside>
    );
  }

  return (
    <aside className="nlbar border-rule bg-wash border-b" aria-label="Newsletter signup">
      <form
        action={action}
        method="post"
        target="_blank"
        onSubmit={onSubmit}
        className="mx-auto flex max-w-[1248px] flex-wrap items-center gap-x-3 gap-y-2 px-6 py-2.5 md:flex-nowrap"
      >
        <p className="hidden shrink-0 font-serif text-[20px] leading-7 font-medium md:block">
          The Lydite {edition === 'daily' ? 'Daily' : 'Weekly'}
        </p>
        <div
          role="radiogroup"
          aria-label="Edition"
          className="rounded-chip border-rule bg-paper order-1 flex shrink-0 border p-0.5 md:order-none md:ml-auto"
        >
          {(['daily', 'weekly'] as const).map((e) => (
            <button
              key={e}
              type="button"
              role="radio"
              aria-checked={edition === e}
              onClick={() => setEdition(e)}
              className={`rounded-[4px] px-3 py-1 text-[14px] leading-5 ${
                edition === e
                  ? 'bg-wash text-ink font-medium shadow-[inset_0_0_0_1px_var(--gold)]'
                  : 'text-ink-2 hover:text-ink'
              }`}
            >
              {e === 'daily' ? 'Daily' : 'Weekly'}
            </button>
          ))}
        </div>
        <input type="hidden" name="tag" value={edition} />
        <label className="sr-only" htmlFor="nl-name">
          Name
        </label>
        <input
          id="nl-name"
          name="metadata__name"
          autoComplete="name"
          placeholder="Name"
          className="border-rule bg-paper placeholder:text-ink-3 hidden h-9 w-40 rounded-[4px] border px-3 text-[15px] lg:block"
        />
        <div className="order-3 flex w-full min-w-0 gap-3 md:order-none md:w-auto md:flex-1 md:justify-end lg:flex-none">
          <label className="sr-only" htmlFor="nl-email">
            Email address
          </label>
          <input
            id="nl-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@email.com"
            className="border-rule bg-paper placeholder:text-ink-3 h-9 min-w-0 flex-1 rounded-[4px] border px-3 text-[15px] md:max-w-64 lg:w-72 lg:max-w-none lg:flex-none"
          />
          <button
            type="submit"
            className="bg-gold text-ink h-9 shrink-0 rounded-[4px] px-4 text-[15px] font-medium hover:bg-[#d6a612]"
          >
            Subscribe
          </button>
        </div>
      </form>
    </aside>
  );
}

/** Inline script, run in <head> before first paint. Keep it tiny and dependency-free. */
export const NLBAR_HEAD_SCRIPT = `try{if(localStorage.getItem('${NLBAR_KEY}')==='1')document.documentElement.setAttribute('data-nlbar','hidden')}catch(e){}`;
