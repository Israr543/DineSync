'use client'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { clock, day, money } from '@/lib/core'
import { Loading, useData } from '@/components/ui'
import type { report } from '@/server/analytics'
type Report = Awaited<ReturnType<typeof report>>
export function Stats({ items }: { items: (string | number)[][] }) {
  return (
    <div className="metrics">
      {items.map(([k, v]) => (
        <article key={k}>
          <small>{k}</small>
          <strong>{v}</strong>
        </article>
      ))}
    </div>
  )
}
function Ranking({
  title,
  rows,
  cash = false,
}: {
  title: string
  rows: { name: string; value: number }[]
  cash?: boolean
}) {
  return (
    <article className="box stack">
      <h3>{title}</h3>
      {rows.length ? (
        rows.map((r) => (
          <div className="rank" key={r.name}>
            <div className="row between">
              <span>{r.name}</span>
              <b>{cash ? money(r.value) : r.value}</b>
            </div>
            <meter min={0} max={Math.max(1, ...rows.map((v) => v.value))} value={r.value} />
          </div>
        ))
      ) : (
        <small>No records in this period</small>
      )}
    </article>
  )
}
function Trend({ rows, cash = false }: { rows: Report['daily']; cash?: boolean }) {
  return (
    <div className="plot">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={rows.map((d) => ({
            ...d,
            date: d.date.slice(5),
            value: cash ? d.value / 100 : d.value,
          }))}
          margin={{ top: 14, right: 8, bottom: 0, left: 0 }}
        >
          <defs>
            <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#1c7851" stopOpacity={0.22} />
              <stop offset="100%" stopColor="#1c7851" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="4 5" />
          <XAxis dataKey="date" axisLine={false} tickLine={false} />
          <YAxis
            width={55}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => (v >= 1000 ? v / 1000 + 'k' : v)}
          />
          <Tooltip />
          <Area
            name={cash ? 'PKR' : 'Orders'}
            dataKey="value"
            type="monotone"
            stroke="#176b4d"
            fill="url(#area)"
            strokeWidth={3}
            dot={{ r: 3 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
export default function Overview({ query, view }: { query: string; view: string }) {
  const { data: r, failure } = useData<Report>(
    'manage/' + (view === 'Overview' ? 'report' : 'advanced') + '?' + query,
    20000,
  )
  if (!r) return <Loading error={failure} />
  const x = r.advanced
  const mins = (v: number | null) => (v === null ? '—' : v + ' min')
  if (view === 'AI insights' && x)
    return (
      <div className="stack">
        <div className="box stack">
          <h2>Rule-based insights</h2>
          <small>Based on observed orders for the selected period. No trained AI model is used.</small>
          {x.insights.length ? (
            x.insights.map((s) => <p key={s}>{s}</p>)
          ) : (
            <p>More order history is needed.</p>
          )}
        </div>
        <div className="box">
          <h3>Recent daily demand</h3>
          <Trend rows={x.history} />
        </div>
        <div className="box">
          <h3>Next seven days · estimated orders</h3>
          {x.forecast ? (
            <>
              <Trend rows={x.forecast.next} />
              <p>
                Mean of the last three matching weekdays, rounded to whole orders. Prior week backtest
                mean absolute error was {x.forecast.mae} orders per day. This forecast always starts
                today.
              </p>
            </>
          ) : (
            <p>Collect 28 days of history with at least 14 trading days first.</p>
          )}
        </div>
      </div>
    )
  return (
    <div className="stack">
      {failure && <p>{failure}</p>}
      <Stats
        items={[
          [
            query.includes('from=' + day(Date.now())) ? 'Today’s revenue' : 'Settled revenue',
            money(r.revenue),
          ],
          ['Orders placed', r.orders],
          ['Average paid order', money(r.average)],
          ['Tables in use', r.live + ' / ' + r.capacity],
        ]}
      />
      <div className="charts">
        <article className="box">
          <h3>Revenue trend</h3>
          <small>Settled payments · PKR</small>
          <Trend rows={r.daily} cash />
        </article>
        <Ranking title="Top dishes · units" rows={r.top.slice(0, 5)} />
      </div>
      <Stats
        items={[
          ['Average preparation', mins(r.prep)],
          ['Guest rating', r.rating === null ? '—' : r.rating + ' / 5'],
          ['Open bills', money(r.unpaid)],
          ['Occupancy', r.capacity ? Math.round((100 * r.live) / r.capacity) + '%' : '—'],
        ]}
      />
      {r.alerts.length > 0 && <div className="note">{r.alerts.join(' · ')}</div>}
      <div className="charts">
        <article className="box">
          <h3>Orders by hour · PKT</h3>
          <div className="plot">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={[...r.hours].sort((a, b) => a.name.localeCompare(b.name))}>
                <XAxis dataKey="name" />
                <YAxis width={32} />
                <Tooltip />
                <Bar dataKey="value" name="Orders" fill="#176b4d" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
        <Ranking title="Order status" rows={r.statuses} />
      </div>
      <div className="charts">
        <article className="box stack">
          <h3>Recent transactions</h3>
          {r.transactions.map((t) => (
            <div key={t.id} className="row between">
              <small>
                {day(t.createdAt)} · {clock(t.createdAt)}
              </small>
              <span>{t.method}</span>
              <b>{money(t.amount)}</b>
            </div>
          ))}
          {!r.transactions.length && <p>No payments yet.</p>}
        </article>
        <Ranking title="Category sales · before charges" rows={r.categories} cash />
      </div>
      {x && view === 'Analytics' && (
        <>
          <Stats
            items={[
              ['Last 7 days', money(x.week)],
              ['Last 30 days', money(x.month)],
              ['Prior period growth', x.growth === null ? '—' : x.growth + '%'],
              ['Cancelled', x.cancel + '%'],
              ['Confirmation', mins(x.confirm)],
              ['Request resolution', mins(x.resolution)],
              ['Table duration', mins(x.duration)],
            ]}
          />
          <div className="charts">
            <Ranking title="Payment methods" rows={x.methods} cash />
            <Ranking title="Lowest sales · units" rows={x.low} />
          </div>
        </>
      )}
    </div>
  )
}
