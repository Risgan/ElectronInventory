export interface TableSkeletonProps {
  rows?: number;
  columns?: number;
  className?: string;
}

export function TableSkeleton({
  rows = 6,
  columns = 5,
  className = '',
}: TableSkeletonProps) {
  const rowIndices = Array.from({ length: rows }, (_, i) => i);
  const colIndices = Array.from({ length: columns }, (_, i) => i);

  return (
    <div
      role="status"
      aria-label="Cargando datos..."
      className={['w-full overflow-hidden rounded-lg border border-slate-200 bg-white', className]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="border-b border-slate-200 bg-slate-50 px-3 py-2.5">
        <div
          className="grid gap-3"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {colIndices.map((col) => (
            <div key={col} className="h-3.5 w-3/4 animate-pulse rounded bg-slate-200" />
          ))}
        </div>
      </div>

      <div className="divide-y divide-slate-100">
        {rowIndices.map((row) => (
          <div key={row} className="px-3 py-2.5">
            <div
              className="grid gap-3"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {colIndices.map((col) => (
                <div
                  key={col}
                  className={[
                    'h-4 animate-pulse rounded bg-slate-200/80',
                    col === 0 ? 'w-2/3' : col === columns - 1 ? 'ml-auto w-1/2' : 'w-full',
                  ].join(' ')}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
