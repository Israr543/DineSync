'use client'
import { useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  BarChart3,
  BookOpen,
  BrainCircuit,
  CreditCard,
  LayoutDashboard,
  Menu,
  MessagesSquare,
  QrCode,
  ReceiptText,
  Settings,
  Users,
  X,
} from 'lucide-react'
import {
  api,
  Brand,
  BranchSelect,
  Lines,
  Loading,
  Logout,
  Totals,
  useAction,
  useData,
} from '@/components/ui'
import { clock, day, money, titles, entitled } from '@/lib/core'
import type { orderList } from '@/server/management'
import Overview from './overview'
import { EditorDialog, MenuRow, type Workspace, type Editor, type Save } from './manage-forms'
const links = [
  ['Overview', LayoutDashboard],
  ['Live operations', Activity],
  ['Orders', ReceiptText],
  ['Menu management', BookOpen],
  ['Tables & QR', QrCode],
  ['Staff', Users],
  ['Analytics', BarChart3],
  ['AI insights', BrainCircuit],
  ['Feedback', MessagesSquare],
  ['Subscription', CreditCard],
  ['Settings', Settings],
] as const
function Orders({ query, d }: { query: string; d: Workspace }) {
  const [q, find] = useState(''),
    [status, filter] = useState(''),
    [page, set] = useState(1),
    [table, pick] = useState('')
  const params = query + '&' + new URLSearchParams({ q, status, table, page: String(page) })
  const { data, failure } = useData<Awaited<ReturnType<typeof orderList>>>('manage/orders?' + params)
  return (
    <div className="box stack">
      <div className="row wraprow">
        <input
          aria-label="Find orders"
          placeholder="Order number or dish"
          value={q}
          onChange={(e) => {
            find(e.target.value)
            set(1)
          }}
        />
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => {
            filter(e.target.value)
            set(1)
          }}
        >
          <option value="">All statuses</option>
          {Object.entries(titles).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          aria-label="Table"
          value={table}
          onChange={(e) => {
            pick(e.target.value)
            set(1)
          }}
        >
          <option value="">All tables</option>
          {d.tables.map((t) => (
            <option value={t.id} key={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <a className="btn" href={'/api/manage/csv?' + params}>
          Export CSV
        </a>
      </div>
      {!data ? (
        <Loading error={failure} />
      ) : (
        <>
          <small>{data.count} matching orders</small>
          {data.rows.map((o) => (
            <details className="orderdetail" key={o.id}>
              <summary>
                #{o.number} · {o.visit.table.name} · {day(o.createdAt)} · {titles[o.status]} ·{' '}
                {money(o.total)}
              </summary>
              <Lines order={o} />
              <Totals bill={o} />
              {o.history.map((h) => (
                <small key={h.id}>
                  {clock(h.createdAt)} · {titles[h.status]} {h.reason}
                </small>
              ))}
              {o.visit.bill?.payment && (
                <p>
                  Combined receipt · {o.visit.bill.payment.method} · {money(o.visit.bill.payment.amount)}{' '}
                  · {day(o.visit.bill.payment.createdAt)}
                </p>
              )}
              <button onClick={() => print()}>Print order</button>
            </details>
          ))}
          <div className="row">
            <button disabled={page <= 1} onClick={() => set(page - 1)}>
              Previous
            </button>
            {page}
            <button disabled={page * 15 >= data.count} onClick={() => set(page + 1)}>
              Next
            </button>
          </div>
        </>
      )}
    </div>
  )
}
export default function Dashboard() {
  const [branch, set] = useState(''),
    [view, show] = useState('Overview'),
    [mobile, toggle] = useState(false),
    [editor, edit] = useState<Editor>()
  const [period, select] = useState('7'),
    [from, start] = useState(day(Date.now() - 6 * 86400000)),
    [to, end] = useState(day(Date.now()))
  const {
    data: d,
    refresh,
    failure,
  } = useData<Workspace>('manage/workspace?branch=' + branch, view === 'Live operations' ? 4000 : 0)
  const a = useAction()
  if (!d) return <Loading error={failure} />
  const owner = d.role === 'OWNER',
    premium = d.sub.plan === 'PREMIUM',
    pro = d.sub.plan !== 'STARTER'
  const base = 'branch=' + d.branch.id,
    query = base + '&from=' + from + '&to=' + to
  const save: Save = (action, body) =>
    a.run(async () => {
      await api('manage/' + action + '?' + base, body)
      edit(undefined)
      await refresh()
    }, 'Saved')
  const dates = ['Overview', 'Orders', 'Analytics', 'AI insights'].includes(view)
  return (
    <main className="dashboard">
      {a.notice}
      <aside className={'sidebar ' + (mobile ? 'open' : '')}>
        <Brand />
        <nav>
          {links
            .filter(
              ([n]) =>
                (owner || !['Settings', 'Staff'].includes(n)) &&
                (premium || !['Analytics', 'AI insights'].includes(n)) &&
                (pro || !['Feedback', 'Live operations'].includes(n)),
            )
            .map(([n, Icon]) => (
              <button
                key={n}
                className={view === n ? 'active' : ''}
                onClick={() => {
                  show(n)
                  toggle(false)
                }}
              >
                <Icon size={19} />
                {n}
              </button>
            ))}
        </nav>
        <div>
          <strong>{d.name}</strong>
          <small>
            {d.role} · {d.sub.plan}
          </small>
        </div>
      </aside>
      <section className="workspace">
        <header className="row between wraprow">
          <button
            aria-label="Navigation"
            className="hamburger soft icon"
            onClick={() => toggle(!mobile)}
          >
            {mobile ? <X /> : <Menu />}
          </button>
          <div>
            <b>{d.branch.restaurant.name}</b>
            {d.branch.restaurant.demo && <small>Fictional demonstration</small>}
          </div>
          <div className="row">
            <BranchSelect
              data={d}
              set={(s) => {
                set(s)
                show('Overview')
              }}
            />
            <Logout />
          </div>
        </header>
        <div className="row between wraprow heading">
          <h1>{view}</h1>
          {dates && (
            <div className="row wraprow">
              <select
                aria-label="Date range"
                value={period}
                onChange={(e) => {
                  const v = e.target.value
                  select(v)
                  if (v !== 'custom') {
                    start(day(Date.now() - (v === '0' ? 1 : Number(v) - 1) * 86400000))
                    end(day(Date.now() - (v === '0' ? 1 : 0) * 86400000))
                  }
                }}
              >
                <option value="1">Today</option>
                <option value="0">Yesterday</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="custom">Custom dates</option>
              </select>
              {period === 'custom' && (
                <>
                  <input
                    type="date"
                    aria-label="Start date"
                    value={from}
                    onChange={(e) => start(e.target.value)}
                  />
                  <input
                    type="date"
                    aria-label="End date"
                    value={to}
                    onChange={(e) => end(e.target.value)}
                  />
                </>
              )}
            </div>
          )}
        </div>
        {['Overview', 'Analytics', 'AI insights'].includes(view) && (
          <Overview query={query} view={view} />
        )}
        {view === 'Orders' && <Orders key={query} query={query} d={d} />}
        {view === 'Live operations' && (
          <>
            <div className="row wraprow">
              <Link href="/staff/waiter" className="btn">
                Dining floor
              </Link>
              <Link href="/staff/kitchen" className="btn">
                Kitchen display
              </Link>
            </div>
            <div className="grid3">
              {d.tables.map((t) => (
                <article className="box stack" key={t.id}>
                  <b>{t.name}</b>
                  {t.visits.length ? (
                    t.visits[0].orders.map((o) => (
                      <small key={o.number}>
                        #{o.number} · {titles[o.status]} · {money(o.total)}
                      </small>
                    ))
                  ) : (
                    <small>Available</small>
                  )}
                  {t.visits[0]?.requests.map((r) => (
                    <span key={r.type}>{r.type} requested</span>
                  ))}
                </article>
              ))}
            </div>
          </>
        )}
        {view === 'Menu management' && (
          <div className="stack">
            <div className="row">
              <button onClick={() => edit({ type: 'category' })}>New category</button>
              <button disabled={!d.categories.length} onClick={() => edit({ type: 'dish' })}>
                New dish
              </button>
            </div>
            {d.categories.map((c) => (
              <article className="box" key={c.id}>
                <div className="row between wraprow">
                  <h2>{c.name}</h2>
                  <div className="row">
                    <button className="text" onClick={() => edit({ type: 'category', id: c.id })}>
                      Edit category
                    </button>
                    {!c.items.length && (
                      <button
                        className="text"
                        onClick={() => {
                          if (confirm('Delete empty category?')) save('removeCategory', { id: c.id })
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
                {c.items.map((i) => (
                  <MenuRow
                    key={i.id}
                    item={i}
                    edit={() => edit({ type: 'dish', id: i.id })}
                    save={save}
                  />
                ))}
              </article>
            ))}
          </div>
        )}
        {view === 'Tables & QR' && (
          <>
            <button onClick={() => edit({ type: 'table' })}>New table</button>
            <div className="grid3">
              {d.tables.map((t) => (
                <article className="box stack" key={t.id}>
                  <h3>{t.name}</h3>
                  <small>
                    {t.capacity} seats ·{' '}
                    {!t.active ? 'Inactive' : t.visits.length ? 'Occupied' : 'Available'}
                  </small>
                  <div className="row wraprow">
                    <button onClick={() => edit({ type: 'qr', id: t.id })}>View QR</button>
                    <button className="soft" onClick={() => edit({ type: 'table', id: t.id })}>
                      Edit
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
        {view === 'Staff' && (
          <div className="stack">
            <div>
              <button onClick={() => edit({ type: 'staff' })}>New staff member</button>
            </div>
            {d.staff.map((s) => (
              <article key={s.id} className="box row between wraprow">
                <div>
                  <b>
                    {s.user.name} · {s.role}
                  </b>
                  <small>
                    {s.user.email} · {s.active ? 'Active' : 'Inactive'} ·{' '}
                    {d.activity.find((x) => x.userId === s.userId)?._count ?? 0} logged actions
                  </small>
                </div>
                {s.role !== 'OWNER' && (
                  <button className="soft" onClick={() => edit({ type: 'staff', id: s.id })}>
                    Edit access
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
        {view === 'Feedback' && (
          <div className="stack">
            {!d.feedback.length && <p>No guest reviews yet.</p>}
            {d.feedback.map((f) => (
              <article key={f.id} className="box">
                <b>
                  {f.overall} / 5 · {day(f.createdAt)}
                </b>
                <small>
                  Food {f.food}/5 · Service {f.service}/5
                </small>
                <p>{f.comment}</p>
              </article>
            ))}
          </div>
        )}
        {view === 'Subscription' && (
          <>
            <p>
              {d.sub.plan} · {d.sub.status} · Demonstration activation only
            </p>
            <div className="grid3">
              {d.plans.map((p) => (
                <article key={p.id} className="box stack">
                  <h3>{p.code}</h3>
                  <b>{money(p.monthly)} / month</b>
                  <small>Per branch</small>
                  {owner && !entitled(d.sub.plan, p.code) && (
                    <button
                      disabled={d.sub.requested === p.code}
                      onClick={() => save('upgrade', { plan: p.code })}
                    >
                      {d.sub.requested === p.code ? 'Requested' : 'Request upgrade'}
                    </button>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
        {view === 'Settings' && (
          <form
            className="box stack"
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              save('settings', {
                name: f.get('name'),
                taxBps: Math.round(Number(f.get('tax')) * 100),
                serviceBps: Math.round(Number(f.get('fee')) * 100),
              })
            }}
          >
            <label>
              Branch name
              <input required name="name" defaultValue={d.branch.name} />
            </label>
            <label>
              Tax %
              <input
                type="number"
                name="tax"
                step=".01"
                min="0"
                max="50"
                defaultValue={d.branch.taxBps / 100}
              />
            </label>
            <label>
              Service charge %
              <input
                type="number"
                name="fee"
                min="0"
                max="50"
                step=".01"
                defaultValue={d.branch.serviceBps / 100}
              />
            </label>
            <button>Save settings</button>
            {premium && (
              <button type="button" className="soft" onClick={() => edit({ type: 'branch' })}>
                Add demonstration branch
              </button>
            )}
          </form>
        )}
        {editor && (
          <EditorDialog editor={editor} d={d} close={() => edit(undefined)} save={save} busy={a.busy} />
        )}
      </section>
    </main>
  )
}
