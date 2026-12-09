import { directoryRows } from '@/lib/directory';

export const dynamic = 'force-static';

/** Prebuilt Directory index (~470 rows). The Directory page loads it to sort, filter and paginate client-side. */
export function GET() {
  return Response.json(directoryRows());
}
