import { MovedPage, movedMetadata } from '@/components/MovedPage';

// Retired 2026-12-14 (AI-infrastructure pivot): fintech stories now live in Your Money.
export const metadata = movedMetadata('Fintech', '/news/money');

export default function FintechMoved() {
  return <MovedPage title="Fintech" to="/news/money" toLabel="part of Your Money" />;
}
