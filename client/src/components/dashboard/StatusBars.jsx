import { Link, useNavigate } from 'react-router'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { STATUSES } from '../../lib/constants.js'
import { ChartTable, ChartTooltip, STATUS_COLORS, StatusLegend } from './parts.jsx'

const ROW_HEIGHT = 44

// One horizontal bar per row, split into pending, in progress and resolved.
// rows: [{ name, label, total, pending, in_progress, resolved, hrefFor(status?) }]. Clicking opens that list.
export function StatusBars({ rows, caption, nameColumn }) {
  const navigate = useNavigate()

  return (
    <div>
      <StatusLegend />
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <ul>
          {rows.map((row) => (
            <li key={row.name}>
              <Link to={row.hrefFor()} className="flex h-11 items-center justify-between gap-4 rounded-lg hover:underline">
                {row.label}
                <span className="tabular font-semibold">
                  {row.total}
                  <span className="sr-only"> issues</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <div aria-hidden="true" style={{ height: rows.length * ROW_HEIGHT }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
              <XAxis type="number" hide domain={[0, 'dataMax']} />
              <YAxis type="category" dataKey="name" hide />
              <Tooltip
                cursor={{ fill: 'var(--sunken)' }}
                isAnimationActive={false}
                content={({ active, payload }) =>
                  active && payload?.length ? (
                    <ChartTooltip
                      title={payload[0].payload.name}
                      rows={STATUSES.map(({ value, label }) => ({
                        label,
                        value: payload[0].payload[value],
                        color: STATUS_COLORS[value],
                      }))}
                    />
                  ) : null
                }
              />
              {STATUSES.map(({ value }) => (
                <Bar
                  key={value}
                  dataKey={value}
                  stackId="status"
                  fill={STATUS_COLORS[value]}
                  stroke="var(--paper)"
                  strokeWidth={2}
                  barSize={22}
                  isAnimationActive={false}
                  className="cursor-pointer"
                  onClick={(bar) => navigate((bar.payload ?? bar).hrefFor(value))}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <ChartTable caption={caption} columns={[nameColumn, ...STATUSES.map(({ label }) => label), 'Total']}>
        {rows.map((row) => (
          <tr key={row.name}>
            <th scope="row" className="py-2 pr-4 font-normal">
              {row.name}
            </th>
            {STATUSES.map(({ value }) => (
              <td key={value} className="py-2 pr-4">
                <Link to={row.hrefFor(value)} className="inline-flex min-h-11 min-w-11 items-center text-brand underline">
                  {row[value]}
                </Link>
              </td>
            ))}
            <td className="py-2 pr-4 font-semibold">{row.total}</td>
          </tr>
        ))}
      </ChartTable>
    </div>
  )
}
