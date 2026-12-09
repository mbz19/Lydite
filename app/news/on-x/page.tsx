import type { Metadata } from 'next';
import { OnXSection } from '@/components/news/OnXSection';
import { Container, PageTitle } from '@/components/ui';
import { getSharedLinks, getXPosts, showOnX } from '@/lib/data';
import { siteConfig } from '@/site.config';

export const metadata: Metadata = {
  title: 'On X',
  description: 'What regulators, founders, researchers and journalists are saying on X. Coming soon.',
};

export default function OnXPage() {
  return (
    <Container>
      <PageTitle>On X</PageTitle>
      {!siteConfig.x.enabled && (
        <div className="border-rule bg-wash max-w-2xl rounded-[4px] border p-6">
          <p className="font-serif text-[24px] leading-8 font-medium">Coming soon</p>
          <p className="text-ink-2 mt-3">
            On X will follow a curated list of regulators, founders, researchers and journalists, summarize
            what they post, and link to every original post. It turns on when the budget allows access to the
            X API.
          </p>
          <p className="text-ink-2 mt-3">
            Posts on X will only ever feed this tab. They are never a source for Deals or for facts in other
            sections.
          </p>
        </div>
      )}
      {showOnX() && (
        <div className="mt-16">
          <OnXSection posts={getXPosts()} links={getSharedLinks()} enabled={siteConfig.x.enabled} />
        </div>
      )}
    </Container>
  );
}
