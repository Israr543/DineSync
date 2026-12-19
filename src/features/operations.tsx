'use client'
import { useEffect, useRef, useState } from 'react'
import { Maximize2 } from 'lucide-react'
import { clock, elapsed, money, titles, sum } from '@/lib/core'
import {
  api,
  Brand,
  BranchSelect,
  Lines,
  Loading,
  Logout,
  Modal,
  Totals,
  useAction,
  useData,
  type Board,
  type Item,
  type MenuData,
  type Ticket,
} from '@/components/ui'
import Customize from './customize'
type FloorTable = Board['tables'][number]
function state(t: FloorTable) {
  const v = t.visits[0]
  if (!v) return 'Available'
  if (v.bill) return 'Bill requested'
  for (const s of ['READY', 'PENDING', 'PREPARING', 'CONFIRMED'] as const)
    if (v.orders.some((o) => o.status === s)) return titles[s]
  return 'Occupied'
}
export default function Operations({ kitchen }: { kitchen: boolean }) {
  const [branch, set] = useState(''),
    [current, choose] = useState(''),
    [search, find] = useState(''),
    [past, history] = useState(false)
  const [manual, show] = useState<MenuData>(),
    [dish, pick] = useState<Item>(),
    [reject, reason] = useState<Ticket>()
  const {
    data: d,
    refresh,
    failure,
  } = useData<Board>('staff/' + (kitchen ? 'kitchen' : 'floor') + '?branch=' + branch, 4000)
  const a = useAction(),
    last = useRef(''),
    { setToast } = a
  useEffect(() => {
    if (!d) return
    const ids = d.tables
      .flatMap((t) =>
        t.visits.flatMap((v) => [
          ...v.orders.filter((o) => o.status === (kitchen ? 'CONFIRMED' : 'PENDING')),
          ...v.requests.filter((r) => r.status === 'OPEN'),
        ]),
      )
      .map((o) => o.id)
    if (last.current && ids.some((id) => !last.current.includes(id)))
      setToast('New ticket or service request')
    last.current = ' ' + ids.join(',')
  }, [d, kitchen, setToast])
  if (!d) return <Loading error={failure} />
  const selected = d.tables.find((t) => t.id === current),
    v = selected?.visits[0],
    b = d.branch.id
  function act(t: FloorTable, action: string, body: object = {}) {
    return a.run(async () => {
      await api('staff/' + action + '?branch=' + b, { tableId: t.id, visitId: t.visits[0]?.id, ...body })
      reason(undefined)
      pick(undefined)
      show(undefined)
      await refresh()
    }, 'Updated')
  }
  const tickets = d.tables
    .flatMap((t) => t.visits.flatMap((v) => v.orders.map((o) => ({ o, t }))))
    .filter(({ o, t }) =>
      (t.name + ' ' + o.number + ' ' + o.items.map((i) => i.name).join())
        .toLowerCase()
        .includes(search.toLowerCase()),
    )
  function ticket(o: Ticket, t: FloorTable) {
    const mins = elapsed(o.createdAt),
      late = mins > o.minutes && !['SERVED', 'CANCELLED', 'COMPLETED'].includes(o.status)
    return (
      <article className={'box stack ticket ' + (late ? 'late' : '')} key={o.id}>
        <div className="row between">
          <h3>
            #{o.number} · {t.name}
          </h3>
          <span className="badge">{titles[o.status]}</span>
        </div>
        <small>
          {clock(o.createdAt)} · {mins} min elapsed · {o.minutes} min estimate
        </small>
        <Lines order={o} />
        {kitchen &&
          o.status === 'PREPARING' &&
          o.items.map((i) => (
            <button
              disabled={i.ready || a.busy}
              className="soft"
              key={i.id}
              onClick={() => act(t, 'item', { orderId: o.id, itemId: i.id })}
            >
              {i.ready ? 'Ready' : 'Mark ready'} · {i.name}
            </button>
          ))}
        {((kitchen && ['CONFIRMED', 'PREPARING'].includes(o.status)) ||
          (!kitchen && ['PENDING', 'READY'].includes(o.status))) && (
          <button
            disabled={a.busy || (o.status === 'PREPARING' && o.items.some((i) => !i.ready))}
            onClick={() =>
              act(t, 'stage', {
                orderId: o.id,
                status: (
                  {
                    PENDING: 'CONFIRMED',
                    CONFIRMED: 'PREPARING',
                    PREPARING: 'READY',
                    READY: 'SERVED',
                  } as Record<string, string>
                )[o.status],
              })
            }
          >
            {
              {
                PENDING: 'Confirm & send',
                CONFIRMED: 'Start preparation',
                PREPARING: 'Order ready',
                READY: 'Mark served',
                CANCELLED: '',
                SERVED: '',
                COMPLETED: '',
              }[o.status]
            }
          </button>
        )}
        {!kitchen && o.status === 'PENDING' && (
          <button className="outline" onClick={() => reason(o)}>
            Reject order
          </button>
        )}
      </article>
    )
  }
  return (
    <main className="ops wrap">
      {a.notice}
      <header className="row between wraprow">
        <Brand />
        <div className="row wraprow">
          <BranchSelect
            data={d}
            set={(s) => {
              set(s)
              choose('')
            }}
          />
          {kitchen && (
            <button
              className="icon soft"
              aria-label="Fullscreen"
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
              }
            >
              <Maximize2 size={18} />
            </button>
          )}
          <Logout />
        </div>
      </header>
      <div className="row between wraprow">
        <h1>{kitchen ? 'Kitchen display' : 'Dining floor'}</h1>
        <small>{failure || d.branch.restaurant.name + ' · ' + d.name}</small>
      </div>
      {kitchen ? (
        <>
          <div className="row">
            <input
              aria-label="Filter tickets"
              placeholder="Filter by ticket, table or dish"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
            <button className="soft" onClick={() => history(!past)}>
              {past ? 'Active' : 'Completed'}
            </button>
          </div>
          {past ? (
            <div className="grid3">
              {d.completed
                .filter((o) =>
                  (o.visit.table.name + ' ' + o.number).toLowerCase().includes(search.toLowerCase()),
                )
                .map((o) => (
                  <div className="box" key={o.id}>
                    <h3>
                      #{o.number} · {o.visit.table.name}
                    </h3>
                    <Lines order={o} />
                  </div>
                ))}
            </div>
          ) : (
            <div className="grid3 kanban">
              {['CONFIRMED', 'PREPARING', 'READY'].map((s, n) => {
                const queue = tickets
                  .filter((x) => x.o.status === s)
                  .sort((x, y) => x.o.number - y.o.number)
                return (
                  <section className="stack" key={s}>
                    <h2>
                      {['New orders', 'Preparing', 'Ready'][n]} · {queue.length}
                    </h2>
                    {queue.map(({ o, t }) => ticket(o, t))}
                    {!queue.length && <p>Queue clear</p>}
                  </section>
                )
              })}
            </div>
          )}
        </>
      ) : (
        <div className="floor">
          <section>
            <div className="row wraprow summary">
              {['PENDING', 'CONFIRMED', 'PREPARING', 'READY'].map((s) => (
                <span key={s}>
                  {s.toLowerCase()} · {tickets.filter(({ o }) => o.status === s).length}
                </span>
              ))}
            </div>
            <div className="tables">
              {d.tables.map((t) => (
                <button
                  key={t.id}
                  className={
                    'tableCard ' +
                    (current === t.id ? 'selected ' : '') +
                    (t.visits.length ? 'active' : '')
                  }
                  onClick={() => choose(t.id)}
                >
                  <b>{t.name}</b>
                  <span>{state(t)}</span>
                  <small>
                    {t.visits[0] ? elapsed(t.visits[0].createdAt) + ' min' : t.capacity + ' seats'}
                  </small>
                </button>
              ))}
            </div>
            <h2>Service requests</h2>
            {!d.tables.some((t) => t.visits[0]?.requests.some((r) => r.status !== 'RESOLVED')) && (
              <p>No outstanding requests.</p>
            )}
            {d.tables.map((t) =>
              t.visits[0]?.requests
                .filter((r) => r.status !== 'RESOLVED')
                .map((r) => (
                  <div className="row between box wraprow" key={r.id}>
                    <button className="text" onClick={() => choose(t.id)}>
                      {t.name} · {r.type} · {elapsed(r.createdAt)} min
                    </button>
                    <button disabled={a.busy} onClick={() => act(t, 'service', { requestId: r.id })}>
                      {r.status === 'OPEN' ? 'Acknowledge' : 'Resolve'}
                    </button>
                  </div>
                )),
            )}
          </section>
          <aside className="stack">
            {!selected ? (
              <div className="box">
                <h2>Select a table</h2>
                <p>View tickets, take an order or settle a bill.</p>
              </div>
            ) : (
              <>
                <h2>{selected.name}</h2>
                {!v ? (
                  <button onClick={() => act(selected, 'open')}>Open table</button>
                ) : (
                  <>
                    {!v.bill && (
                      <button
                        onClick={() =>
                          a.run(async () => show(await api<MenuData>('staff/menu?branch=' + b)))
                        }
                      >
                        Take order
                      </button>
                    )}
                    {v.orders.map((o) => ticket(o, selected))}
                    {!v.orders.some((o) => o.status !== 'CANCELLED') ? (
                      <button className="outline" onClick={() => act(selected, 'close')}>
                        Close empty table
                      </button>
                    ) : (
                      <div className="box stack">
                        <Totals bill={sum(v.orders)} />
                        {!v.bill ? (
                          <button onClick={() => act(selected, 'bill', { method: 'CASH' })}>
                            Generate cash bill
                          </button>
                        ) : (
                          <>
                            <b>
                              {v.bill.method} · {v.bill.method === 'CASH' ? 'Cash' : 'Simulated payment'}
                            </b>
                            <button
                              onClick={() => {
                                if (
                                  confirm('Confirm ' + money(v.bill!.total) + ' and close this table?')
                                )
                                  void act(selected, 'settle')
                              }}
                            >
                              Confirm payment & close
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </aside>
          {manual && !dish && (
            <Modal title="Take order" close={() => show(undefined)}>
              {manual.categories.flatMap((c) =>
                c.items
                  .filter((i) => i.available)
                  .map((i) => (
                    <button className="soft" key={i.id} onClick={() => pick(i)}>
                      {i.name} · {money(i.price)}
                    </button>
                  )),
              )}
            </Modal>
          )}
          {dish && selected && (
            <Customize
              item={dish}
              close={() => pick(undefined)}
              save={(l) => act(selected, 'manual', { lines: [l], key: crypto.randomUUID() })}
            />
          )}
          {reject && selected && (
            <Modal title="Reject order" close={() => reason(undefined)}>
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  void act(selected, 'stage', {
                    orderId: reject.id,
                    status: 'CANCELLED',
                    reason: new FormData(e.currentTarget).get('reason'),
                  })
                }}
              >
                <label>
                  Explanation
                  <input name="reason" required />
                </label>
                <button>Confirm rejection</button>
              </form>
            </Modal>
          )}
        </div>
      )}
    </main>
  )
}
