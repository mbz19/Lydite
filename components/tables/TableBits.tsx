/** Table pieces shared by Deals and Directory (usable from client components; no data imports). */
import type { Cell } from '@/lib/directory';

export type SortDir = 'asc' | 'desc';

export function SortHeader({
  label,
  col,
  sort,
  onSort,
  align = 'left',
  className = '',
}: {
  label: string;
  col: string;
  sort: { col: string; dir: SortDir };
  onSort: (col: string) => void;
  align?: 'left' | 'right';
  className?: string;
}) {
  const active = sort.col === col;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`text-ink-2 px-3 py-3 font-medium whitespace-nowrap first:pl-0 ${align === 'right' ? 'text-right' : 'text-left'} ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(col)}
        className={`hover:text-ink inline-flex items-center gap-1 ${active ? 'text-ink' : ''}`}
      >
        {label}
        <span aria-hidden="true" className={`text-[10px] ${active ? 'text-gold-ink' : 'text-ink-3'}`}>
          {active ? (sort.dir === 'asc' ? '▲' : '▼') : '▾'}
        </span>
      </button>
    </th>
  );
}

/** Renders a figure with its status: value + footnote, "Not public", or "Not yet sourced". */
export function FigureCell({
  cell,
  mono = false,
  strong = false,
}: {
  cell: Cell;
  mono?: boolean;
  strong?: boolean;
}) {
  if (cell.status === 'undisclosed') {
    return (
      <span className="text-ink-3" title={cell.title}>
        {cell.text}
      </span>
    );
  }
  if (cell.status === 'unsourced') {
    return (
      <span className="text-ink-3 italic" title={cell.title}>
        {cell.text}
      </span>
    );
  }
  if (cell.status === 'na')
    return (
      <span className="text-ink-3" title={cell.title}>
        {cell.text}
      </span>
    );
  return (
    <span>
      <span className={`${mono ? 'tnum font-mono' : ''} ${strong ? 'text-ink font-medium' : ''}`}>
        {cell.text}
      </span>
      {cell.fn && (
        <sup className="ml-0.5">
          <a
            href={cell.fn.url}
            target="_blank"
            rel="noopener noreferrer"
            title={`[${cell.fn.n}] ${cell.fn.title}`}
            className="text-gold-ink font-mono text-[10px] hover:underline"
          >
            {cell.fn.n}
            <span className="sr-only"> (source: {cell.fn.title})</span>
          </a>
        </sup>
      )}
      {cell.sub && <span className="text-ink-3 block text-[13px] leading-5">{cell.sub}</span>}
    </span>
  );
}

export function TableMapToggle({
  value,
  onChange,
}: {
  value: 'table' | 'map';
  onChange: (v: 'table' | 'map') => void;
}) {
  return (
    <div role="group" aria-label="View" className="rounded-chip border-rule flex shrink-0 border p-0.5">
      {(['table', 'map'] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={`rounded-[4px] px-3 py-1 text-[14px] ${value === v ? 'bg-wash text-ink font-medium shadow-[inset_0_0_0_1px_var(--gold)]' : 'text-ink-2 hover:text-ink'}`}
        >
          {v === 'table' ? 'Table' : 'Map'}
        </button>
      ))}
    </div>
  );
}

export function MapPlaceholder() {
  return (
    <div className="border-rule bg-wash grid h-80 place-items-center rounded-[4px] border border-dashed text-center">
      <div>
        <p className="font-serif text-[22px]">US map coming with the pipeline</p>
        <p className="text-meta text-ink-3 mt-1">The table has everything for now.</p>
      </div>
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder: string;
}) {
  return (
    <label className="block w-full md:w-72">
      <span className="sr-only">{label}</span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="border-rule placeholder:text-ink-3 h-9 w-full rounded-[4px] border bg-[#FAF9F5] px-3 text-[15px]"
      />
    </label>
  );
}
