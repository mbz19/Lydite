import {
  InfraSection,
  ModelsSection,
  PapersSection,
  PersonalFinanceSection,
} from '@/components/news/HomeSections';
import { OnXSection } from '@/components/news/OnXSection';
import { RestOfToday } from '@/components/news/RestOfToday';
import { TodayTop } from '@/components/news/TodayTop';
import { Container } from '@/components/ui';
import { getSharedLinks, getXPosts, showOnX } from '@/lib/data';
import { deskOf } from '@/lib/labels';
import { companyBriefs, getToday, homePool, storiesNewestFirst, toCard } from '@/lib/news';
import { siteConfig } from '@/site.config';

export default function HomePage() {
  // The home page is capped per day (siteConfig.home); the section pages under /news show every story.
  const pool = homePool();
  const today = getToday(pool);
  const infra = storiesNewestFirst('infra', pool).map(toCard);
  const models = storiesNewestFirst('models', pool).map(toCard);
  const papers = storiesNewestFirst('papers', pool).map(toCard);
  // Personal Finance (Your Money + Regulation), newest first; the block shows siteConfig.home.personalFinanceBlock.
  const pf = storiesNewestFirst(undefined, pool)
    .filter((s) => s.section !== 'on-x' && deskOf(s.section) === 'pf')
    .map(toCard);
  const briefs = companyBriefs(models.flatMap((s) => s.companies));

  return (
    <Container>
      {today ? (
        <>
          <TodayTop today={today} />
          <RestOfToday items={today.rest} />
        </>
      ) : (
        <p className="text-ink-3 py-16">No stories yet.</p>
      )}
      <div className="mt-24 space-y-24">
        <InfraSection stories={infra} />
        <ModelsSection stories={models} companies={briefs} />
        <PapersSection stories={papers} />
        <PersonalFinanceSection stories={pf} limit={siteConfig.home.personalFinanceBlock} />
        {showOnX() && (
          <OnXSection posts={getXPosts()} links={getSharedLinks()} enabled={siteConfig.x.enabled} />
        )}
      </div>
    </Container>
  );
}
