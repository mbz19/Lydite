import { siteConfig } from '@/site.config';

/** No-JS subscribe form (native radios map to a Buttondown tag). */
export function SubscribeCard() {
  return (
    <section aria-labelledby="subscribe-card" className="border-rule bg-wash rounded-[4px] border p-6">
      <h2 id="subscribe-card" className="font-serif text-[26px] leading-8 font-medium">
        Get Lydite by email
      </h2>
      <p className="text-ink-2 mt-2">
        AI infrastructure news, chosen by Merik and linked to its sources. Daily or weekly.
      </p>
      <form
        action={`https://buttondown.com/api/emails/embed-subscribe/${siteConfig.buttondown.username}`}
        method="post"
        target="_blank"
        className="mt-4 flex flex-col gap-3"
      >
        <fieldset className="flex gap-5 text-[15px]">
          <legend className="sr-only">Edition</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="tag" value="daily" defaultChecked className="accent-[#E3B21B]" /> Daily
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="tag" value="weekly" className="accent-[#E3B21B]" /> Weekly
          </label>
        </fieldset>
        <div className="flex flex-col gap-3 sm:flex-row">
          <label htmlFor="sc-email" className="sr-only">
            Email address
          </label>
          <input
            id="sc-email"
            type="email"
            name="email"
            required
            autoComplete="email"
            placeholder="you@email.com"
            className="border-rule bg-paper placeholder:text-ink-3 h-11 flex-1 rounded-[4px] border px-3"
          />
          <button
            type="submit"
            className="bg-gold text-ink h-11 rounded-[4px] px-5 font-semibold hover:bg-[#d6a612]"
          >
            Subscribe
          </button>
        </div>
      </form>
    </section>
  );
}
