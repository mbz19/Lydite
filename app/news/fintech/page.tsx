import { MovedPage, movedMetadata } from '@/components/MovedPage';

// Retired 2026-12-14 (AI-infrastructure pivot): fintech stories live in Personal Finance › Fintech (Phase 6).
export const metadata = movedMetadata('Fintech', '/personal-finance/fintech');

export default function FintechMoved() {
  return <MovedPage title="Fintech" to="/personal-finance/fintech" toLabel="part of Personal Finance" />;
}
