import {
  CompaniesSection,
  InfraSection,
  ModelsSection,
  PapersSection,
  RegulationSection,
  YourMoneySection,
} from '@/components/news/HomeSections';
import { LaunchesSection } from '@/components/news/LaunchesSection';
import { OnXSection } from '@/components/news/OnXSection';
import { RestOfToday } from '@/components/news/RestOfToday';
import { TodayTop } from '@/components/news/TodayTop';
import { Container } from '@/components/ui';
import { getLaunches, getSharedLinks, getXPosts, showOnX } from '@/lib/data';
import { companyBriefs, companyColumns, getToday, homePool, storiesNewestFirst, toCard } from '@/lib/news';
import { siteConfig } from '@/site.config';

export default function HomePage() {
  // The home page is capped per day (siteConfig.home); the section pages under /news show every story.
  const pool = homePool();
  const today = getToday(pool);
  const money = storiesNewestFirst('money', pool).map(toCard);
  const infra = storiesNewestFirst('infra', pool).map(toCard);
  const regulation = storiesNewestFirst('regulation', pool).map(toCard);
  const papers = storiesNewestFirst('papers', pool).map(toCard);
  const models = storiesNewestFirst('models', pool).map(toCard);
  const launches = getLaunches();
  const briefs = companyBriefs([
    ...models.flatMap((s) => s.companies),
    ...launches.map((l) => l.companySlug),
  ]);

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
        <YourMoneySection stories={money} />
        <InfraSection stories={infra} />
        <CompaniesSection columns={companyColumns(3, pool)} />
        <RegulationSection stories={regulation} />
        <PapersSection stories={papers} />
        <ModelsSection stories={models} companies={briefs} />
        {showOnX() && (
          <OnXSection posts={getXPosts()} links={getSharedLinks()} enabled={siteConfig.x.enabled} />
        )}
        <LaunchesSection launches={launches} companies={briefs} />
      </div>
    </Container>
  );
}
