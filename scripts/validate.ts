/**
 * Validates every collection and the §12 invariants, then prints the build log:
 * counts per collection, per company source, and one line per company merge.
 * Runs automatically at the start of `next build` (see next.config.ts) and via `pnpm validate`.
 */
import { DataError, validateAll } from '../lib/data';

try {
  const { report, mergeLog } = validateAll();
  console.log('\n▲ Lydite data');
  for (const line of report) console.log('  ' + line);
  for (const line of mergeLog) console.log('  ' + line);
  console.log('  ✓ all collections valid; all invariants hold\n');
} catch (e) {
  if (e instanceof DataError) {
    console.error('\n✗ ' + e.message + '\n');
    process.exit(1);
  }
  throw e;
}
