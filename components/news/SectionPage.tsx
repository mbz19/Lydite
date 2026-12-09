import type { ReactNode } from 'react';
import { storiesNewestFirst, toCard } from '@/lib/news';
import type { NewsSection } from '@/lib/schema';
import { Container, PageTitle } from '../ui';
import { NewsList, type ListKind } from './NewsList';

export function SectionPage({
  section,
  title,
  intro,
  rail,
}: {
  section: Exclude<NewsSection, 'on-x'>;
  title: string;
  intro: ReactNode;
  rail?: ReactNode;
}) {
  const items = storiesNewestFirst(section).map(toCard);
  return (
    <Container>
      <PageTitle sub={intro}>{title}</PageTitle>
      <div className="grid gap-12 md:grid-cols-12">
        <div className={rail ? 'md:col-span-8' : 'md:col-span-12'}>
          <NewsList items={items} kind={section as ListKind} />
        </div>
        {rail && <aside className="md:col-span-4">{rail}</aside>}
      </div>
    </Container>
  );
}
