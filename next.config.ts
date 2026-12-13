import { execSync } from 'node:child_process';
import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';

const nextConfig: NextConfig = {
  output: 'export',
  // GitHub Pages serves the site under /Lydite (see lib/basePath.ts); Cloudflare and local builds leave it unset.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  images: { unoptimized: true },
  trailingSlash: false,
  reactStrictMode: true,
  poweredByHeader: false,
};

export default function config(phase: string): NextConfig {
  // Validate data once, in the main build process, before any page renders. Prints the build log
  // (counts and merge lines) and fails the build on any schema or invariant error. Workers inherit
  // LYDITE_VALIDATED and skip this. lib/data.ts validates again on load, so pages can never render bad data.
  if (phase === PHASE_PRODUCTION_BUILD && !process.env.LYDITE_VALIDATED) {
    execSync('pnpm exec tsx scripts/validate.ts', { stdio: 'inherit' });
    process.env.LYDITE_VALIDATED = '1';
  }
  return nextConfig;
}
