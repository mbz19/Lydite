import Link from 'next/link';
import { Container } from '@/components/ui';

export default function NotFound() {
  return (
    <Container>
      <div className="max-w-xl py-24" data-pagefind-ignore="all">
        <p className="tnum text-gold-ink font-mono text-[14px]">404</p>
        <h1 className="mt-2 font-serif text-[44px] leading-[52px] font-medium">Nothing streaks here.</h1>
        <p className="text-ink-2 mt-4 text-[18px] leading-7">That page doesn&rsquo;t exist, or it moved.</p>
        <p className="mt-8 flex gap-6 font-medium">
          <Link href="/" className="text-gold-ink underline underline-offset-2">
            Today&rsquo;s news
          </Link>
          <Link href="/directory" className="text-gold-ink underline underline-offset-2">
            Directory
          </Link>
        </p>
      </div>
    </Container>
  );
}
