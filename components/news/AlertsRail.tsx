import { getAlerts } from '@/lib/data';
import { formatDateShort } from '@/lib/dates';
import { AGENCY_LABELS } from '@/lib/labels';
import { SampleChip } from '../ui';

/** "Official consumer alerts": latest 5 from the CFPB consumer blog, FTC Consumer Alerts and the IRS newsroom. */
export function AlertsRail() {
  const alerts = getAlerts().slice(0, 5);
  return (
    <div className="border-rule rounded-[4px] border p-5 md:sticky md:top-6">
      <h2 className="text-[15px] font-semibold">Official consumer alerts</h2>
      <p className="text-meta text-ink-3 mt-1">
        From the CFPB consumer blog, FTC Consumer Alerts and the IRS newsroom.
      </p>
      <ul className="mt-3">
        {alerts.map((a) => (
          <li key={a.url} className="border-rule border-t py-3">
            <p className="text-gold-ink flex items-center gap-2 text-[12px] leading-4 font-semibold tracking-[0.06em] uppercase">
              {AGENCY_LABELS[a.agency]}{' '}
              <span className="text-ink-3 font-normal tracking-normal normal-case">
                · {formatDateShort(a.date)}
              </span>
              {a.sample && <SampleChip />}
            </p>
            <a
              href={a.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-gold-ink mt-1 block text-[15px] leading-[22px]"
            >
              {a.title}{' '}
              <span aria-hidden="true" className="text-ink-3">
                ↗
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
