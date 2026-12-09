/**
 * Build-time facts. The footer year is the only place Lydite reads the wall clock:
 * story dates always come from the data (see lib/dates.ts).
 */
export const BUILD_YEAR = new Date().getFullYear();
