import { useNavigate } from 'react-router'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { plural } from '../../lib/format.js'
import { ChartTable, ChartTooltip } from './parts.jsx'

const REPORTED = 'var(--line-strong)'
const RESOLVED = 'var(--resolved)'

const dayFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const dayLabel = (date) => dayFormat.format(new Date(`${date}T00:00:00Z`))

// Issues reported (columns) and resolved (line) on each of the last 30 days. Clicking a day opens its reports.
export function TrendChart({ trend, hrefForDay }) {
  const navigate = useNavigate()
  const reported = trend.reduce((sum, day) => sum + day.reported, 0)
  const resolved = trend.reduce((sum, day) => sum + day.resolved, 0)
  // One tick a week, counted back from today, so the labels never crowd on a phone.
  const ticks = trend.filter((_, index) => (trend.length - 1 - index) % 7 === 0).map((day) => day.date)

  return (
    <div>
      <p className="mb-3 text-muted">
        {plural(reported, 'issue')} reported and {resolved} resolved in the last {trend.length} days.
      </p>
      <ul className="mb-3 flex flex-wrap gap-x-5 text-sm">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="size-3 rounded-sm" style={{ backgroundColor: REPORTED }} />
          Reported
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-0.5 w-4" style={{ backgroundColor: RESOLVED }} />
          Resolved
        </li>
      </ul>
      <div aria-hidden="true" className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={trend}
            margin={{ top: 8, right: 28, bottom: 0, left: 0 }}
            accessibilityLayer={false}
            className="cursor-pointer"
            onClick={(state) => state?.activeLabel && navigate(hrefForDay(state.activeLabel))}
          >
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="date"
              ticks={ticks}
              interval={0}
              tickFormatter={dayLabel}
              tick={{ fill: 'var(--muted)', fontSize: 14 }}
              tickLine={false}
              axisLine={{ stroke: 'var(--line-strong)' }}
            />
            <YAxis allowDecimals={false} tickCount={4} width={28} tick={{ fill: 'var(--muted)', fontSize: 14 }} tickLine={false} axisLine={false} />
            <Tooltip
              isAnimationActive={false}
              cursor={{ fill: 'var(--sunken)' }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <ChartTooltip
                    title={dayLabel(label)}
                    rows={[
                      { label: 'Reported', value: payload[0].payload.reported, color: REPORTED },
                      { label: 'Resolved', value: payload[0].payload.resolved, color: RESOLVED },
                    ]}
                  />
                ) : null
              }
            />
            <Bar dataKey="reported" fill={REPORTED} maxBarSize={16} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <Line dataKey="resolved" stroke={RESOLVED} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ChartTable caption="Issues reported and resolved each day" columns={['Day', 'Reported', 'Resolved']}>
        {trend.map((day) => (
          <tr key={day.date}>
            <th scope="row" className="py-2 pr-4 font-normal">
              {dayLabel(day.date)}
            </th>
            <td className="py-2 pr-4">{day.reported}</td>
            <td className="py-2 pr-4">{day.resolved}</td>
          </tr>
        ))}
      </ChartTable>
    </div>
  )
}
