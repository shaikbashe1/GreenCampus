import { STATUSES } from '../../lib/constants.js'

// Chart colours by status. They follow light and dark mode through the CSS variables in index.css.
export const STATUS_COLORS = { pending: 'var(--pending)', in_progress: 'var(--progress)', resolved: 'var(--resolved)' }

export function Section({ title, children, className = '' }) {
  return (
    <section className={`border-t border-line pt-5 ${className}`}>
      <h2 className="mb-3 text-lg">{title}</h2>
      {children}
    </section>
  )
}

export function StatusLegend() {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {STATUSES.map(({ value, label }) => (
        <li key={value} className="flex items-center gap-2">
          <span aria-hidden="true" className="size-3 rounded-sm" style={{ backgroundColor: STATUS_COLORS[value] }} />
          {label}
        </li>
      ))}
    </ul>
  )
}

// The box that follows the pointer. rows: [{ label, value, color }].
export function ChartTooltip({ title, rows }) {
  return (
    <div className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="font-semibold">{title}</p>
      <ul>
        {rows.map(({ label, value, color }) => (
          <li key={label} className="flex items-center gap-2">
            <span className="h-0.5 w-3" style={{ backgroundColor: color }} />
            <strong className="tabular">{value}</strong>
            <span className="text-muted">{label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// The same numbers as the chart, for screen readers, keyboards and anyone who prefers a table.
export function ChartTable({ caption, columns, children }) {
  return (
    <details className="mt-2">
      <summary className="inline-flex min-h-11 items-center rounded-lg font-semibold text-brand">Show as a table</summary>
      <div className="overflow-x-auto">
        <table className="tabular w-full text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="border-b border-line-strong">
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col" className="py-2 pr-4 font-semibold">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">{children}</tbody>
        </table>
      </div>
    </details>
  )
}
