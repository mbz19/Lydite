import { MovedPage, movedMetadata } from '@/components/MovedPage';

// Retired 2026-12-14 (AI-infrastructure pivot): AI & Tech became Models & Labs.
export const metadata = movedMetadata('AI & Tech', '/news/models');

export default function AiTechMoved() {
  return <MovedPage title="AI & Tech" to="/news/models" toLabel="Models & Labs" />;
}
