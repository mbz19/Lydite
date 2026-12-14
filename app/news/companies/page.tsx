import { MovedPage, movedMetadata } from '@/components/MovedPage';

// Retired 2026-12-14 (AI-infrastructure pivot): company news is on each company's Directory profile.
export const metadata = movedMetadata('Companies', '/directory');

export default function CompaniesMoved() {
  return (
    <MovedPage title="Companies" to="/directory" toLabel="in the Directory, on each company's profile" />
  );
}
