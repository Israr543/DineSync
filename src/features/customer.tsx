'use client'
import { useEffect, useRef, useState } from 'react'
import { BellRing, Check, Clock3, Flame, Leaf, Plus, Search, ShoppingBag, Trash2 } from 'lucide-react'
import { charges, clock, money, priceLine, split, stages, sum, titles, type CartLine } from '@/lib/core'
import {
  api,
  Lines,
  Loading,
  Modal,
  picture,
  Receipt,
  Stepper,
  Totals,
  useAction,
  type Item,
  type Visit,
} from '@/components/ui'
import Customize from './customize'
export default function Customer({ qr }: { qr: string }) {
  const [data, set] = useState<Visit>(),
    [page, setPage] = useState('Menu'),
    [find, search] = useState(''),
    [cat, filter] = useState('All')
  const [cart, update] = useState<CartLine[]>([]),
    [edit, select] = useState<{ item: Item; index?: number }>(),
    [notes, note] = useState('')
  const [people, divide] = useState(1),
    [method, pay] = useState('CASH'),
    [help, ask] = useState(false),
    [failure, fail] = useState('')
  function go(next: string) {
    setPage(next)
    history.replaceState(null, '', '#' + next)
  }
  const key = useRef(''),
    action = useAction(),
    q = '?qr=' + encodeURIComponent(qr)
  const { setToast } = action
  useEffect(() => {
    if (['#Orders', '#Bill'].includes(location.hash)) setPage(location.hash.slice(1))
    let stop = false,
      previous = '',
      counter = 0
    async function load() {
      try {
        if (!counter) await api('guest/join' + q, {})
        const d = await api<Visit>('guest/' + (counter++ % 5 === 0 ? 'menu' : 'poll') + q)
        if (stop) return
        const signature = d.visit.orders.map((o) => o.status).join()
        if (previous && previous !== signature && d.visit.orders.length)
          setToast('Order #' + d.visit.orders[0].number + ' · ' + titles[d.visit.orders[0].status])
        previous = signature
        set((old) => ({ ...old, ...d }))
        fail('')
      } catch (e) {
        if (!stop) fail((e as Error).message)
      }
    }
    void load()
    const timer = setInterval(() => {
      if (!document.hidden) void load()
    }, 4000)
    return () => {
      stop = true
      clearInterval(timer)
    }
  }, [q, setToast])
  if (!data) return <Loading error={failure} />
  const { visit, plan } = data,
    items = data.categories?.flatMap((c) => c.items) ?? [],
    orders = visit.orders
  const subtotal = cart.reduce((s, l) => {
    const i = items.find((i) => i.id === l.id)
    if (!i?.available) return s
    try {
      return s + priceLine(i, l).unitPrice * l.quantity
    } catch {
      return s
    }
  }, 0)
  const totals = charges(subtotal, data),
    bill = sum(orders),
    shares = split(bill.total, people)
  const request = (type: string) =>
    action.run(async () => {
      await api('guest/request' + q, { type, method: type === 'Bill' ? method : undefined })
      ask(false)
      set(await api<Visit>('guest/menu' + q))
    }, type + ' requested')
  const categories = ['All', 'Popular', ...(data.categories?.map((c) => c.name) ?? [])]
  const results = items
    .filter(
      (i) =>
        (cat === 'All' ||
          (cat === 'Popular'
            ? data.popular?.includes(i.id)
            : data.categories?.find((c) => c.name === cat)?.id === i.categoryId)) &&
        (i.name + ' ' + i.description).toLowerCase().includes(find.toLowerCase()),
    )
    .sort((a, b) => Number(b.featured) - Number(a.featured))
  const full = plan !== 'STARTER'
  return (
    <main className="dine wrap">
      {action.notice}
      {failure && <p role="alert">{failure}</p>}
      <header className="row between">
        <div>
          <small className="eyebrow">
            {data.demo ? 'Fictional demo · ' : ''}
            {data.branch}
          </small>
          <h1>{data.restaurant}</h1>
        </div>
        <span className="badge">{data.table}</span>
      </header>
      {visit.closedAt ? (
        <section className="box stack">
          <h2>{visit.bill ? 'Payment confirmed' : 'Visit closed'}</h2>
          <Receipt orders={orders} />
          {visit.bill && (
            <>
              <Totals bill={bill} />
              <p>
                {visit.bill.method} · {clock(visit.closedAt)} ·{' '}
                {visit.bill.method === 'CASH' ? 'Cash' : 'Simulated payment'}
              </p>
              <button className="soft" onClick={() => print()}>
                Print receipt
              </button>
            </>
          )}
          {visit.feedback ? (
            <h3>Thank you for your feedback.</h3>
          ) : (
            visit.bill && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  const f = new FormData(e.currentTarget)
                  void action.run(async () => {
                    await api('guest/feedback' + q, {
                      overall: Number(f.get('overall')),
                      service: Number(f.get('service')),
                      food: Number(f.get('food')),
                      comment: f.get('comment'),
                    })
                    set(await api<Visit>('guest/menu' + q))
                  })
                }}
              >
                <h2>How was your visit?</h2>
                {['overall', 'food', 'service'].map((k) => (
                  <label key={k}>
                    {k}
                    <select name={k} required defaultValue="">
                      <option value="" disabled>
                        Choose a rating
                      </option>
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          {n} / 5
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <label>
                  Comments
                  <textarea name="comment" maxLength={350} />
                </label>
                <button disabled={action.busy}>Submit feedback</button>
              </form>
            )
          )}
          <button
            className="outline"
            onClick={() =>
              action.run(async () => {
                await api('guest/fresh' + q, {})
                location.reload()
              })
            }
          >
            Start a new visit
          </button>
        </section>
      ) : (
        <>
          <nav className="row tabs">
            {['Menu', 'Orders', ...(full ? ['Bill'] : [])].map((p) => (
              <button key={p} className={page === p ? '' : 'soft'} onClick={() => go(p)}>
                {p}
                {p === 'Orders' && orders.length ? ' · ' + orders.length : ''}
              </button>
            ))}
            {full && (
              <button className="soft" onClick={() => ask(true)}>
                <BellRing size={17} />
                Help
              </button>
            )}
          </nav>
          {page === 'Menu' && (
            <>
              <div className="search">
                <Search size={19} />
                <input
                  aria-label="Search menu"
                  placeholder="Search dishes and drinks"
                  value={find}
                  onChange={(e) => search(e.target.value)}
                />
              </div>
              <div className="chips">
                {categories.map((c) => (
                  <button key={c} onClick={() => filter(c)} className={cat === c ? '' : 'outline'}>
                    {c}
                  </button>
                ))}
              </div>
              <h2>{find ? 'Search results' : cat === 'All' ? 'Our menu' : cat}</h2>
              <div className="foodgrid">
                {results.map((i) => (
                  <button
                    key={i.id}
                    className="dish"
                    disabled={!i.available || !!visit.bill}
                    onClick={() => select({ item: i })}
                  >
                    <div className="photo">
                      <img alt="" src={picture(i.image)} />
                      {i.featured && <span>Chef’s pick</span>}
                    </div>
                    <div>
                      <h3>{i.name}</h3>
                      <small>
                        <Clock3 size={14} />
                        {i.minutes} min {i.veg && <Leaf size={15} />}{' '}
                        {i.spice > 0 && (
                          <>
                            <Flame size={15} />
                            {i.spice}/3
                          </>
                        )}
                      </small>
                      <div className="row between">
                        <b>{i.available ? money(i.price) : 'Sold out'}</b>
                        <Plus size={19} />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
              {!results.length && <p>No dishes match. Try another search or category.</p>}
              {!!cart.length && (
                <button className="floating" onClick={() => go('Cart')}>
                  <ShoppingBag size={18} />
                  View cart · {cart.reduce((s, l) => s + l.quantity, 0)} <b>{money(totals.total)}</b>
                </button>
              )}
            </>
          )}
          {edit && (
            <Customize
              item={edit.item}
              line={edit.index === undefined ? undefined : cart[edit.index]}
              close={() => select(undefined)}
              save={(line) => {
                update(
                  edit.index === undefined
                    ? [...cart, line]
                    : cart.map((l, n) => (n === edit.index ? line : l)),
                )
                select(undefined)
              }}
            />
          )}
          {page === 'Cart' && (
            <section className="box stack">
              <h2>Your order</h2>
              {cart.map((l, n) => {
                const item = items.find((i) => i.id === l.id)
                return (
                  <div key={n} className="row between wraprow">
                    <div>
                      <h3>{item?.name ?? 'Unavailable'}</h3>
                      <small>
                        {item?.groups
                          .flatMap((g) =>
                            g.options.filter((o) => l.choices.includes(o.id)).map((o) => o.name),
                          )
                          .join(' · ')}
                      </small>
                      {item?.available && (
                        <button className="text" onClick={() => select({ item, index: n })}>
                          Edit
                        </button>
                      )}
                    </div>
                    <Stepper
                      n={l.quantity}
                      change={(quantity) =>
                        update(cart.map((x, j) => (n === j ? { ...x, quantity } : x)))
                      }
                    />
                    <button
                      className="icon soft"
                      aria-label="Remove item"
                      onClick={() => update(cart.filter((_, j) => j !== n))}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                )
              })}
              <label>
                Order notes
                <textarea value={notes} maxLength={350} onChange={(e) => note(e.target.value)} />
              </label>
              <Totals bill={totals} />
              <button
                disabled={!cart.length || action.busy}
                onClick={() =>
                  action.run(async () => {
                    key.current ||= crypto.randomUUID()
                    await api('guest/order' + q, { key: key.current, notes, lines: cart })
                    key.current = ''
                    update([])
                    note('')
                    go('Orders')
                    set(await api<Visit>('guest/menu' + q))
                  }, 'Order sent to your waiter')
                }
              >
                Place order · {money(totals.total)}
              </button>
            </section>
          )}
          {page === 'Orders' && (
            <section className="stack">
              {!orders.length && <p>Your orders will appear here.</p>}
              {orders.map((o) => (
                <article className="box" key={o.id}>
                  <div className="row between">
                    <h2>Order #{o.number}</h2>
                    <span className="badge">{titles[o.status]}</span>
                  </div>
                  <small>
                    {clock(o.createdAt)} · Estimated prep {o.minutes} min
                  </small>
                  <Lines order={o} />
                  {o.status === 'CANCELLED' ? (
                    <p>{o.history.at(-1)?.reason}</p>
                  ) : (
                    <div className="timeline">
                      {stages.map((s) => (
                        <div key={s} className={o.history.some((h) => h.status === s) ? 'done' : ''}>
                          <Check size={15} />
                          {titles[s]}
                        </div>
                      ))}
                    </div>
                  )}
                  <b>{money(o.total)}</b>
                </article>
              ))}
            </section>
          )}
          {page === 'Bill' && (
            <section className="box stack">
              <h2>Table bill</h2>
              <Receipt orders={orders} />
              <Totals bill={bill} />
              <div className="row between">
                Split equally <Stepper n={people} change={divide} max={50} />
              </div>
              <p>
                {money(shares[0])}
                {shares[0] !== shares.at(-1) ? ' or ' + money(shares.at(-1)!) : ''} per person
              </p>
              <label>
                Payment method
                <select value={method} onChange={(e) => pay(e.target.value)}>
                  <option value="CASH">Cash</option>
                  <option value="CARD">Card (simulated)</option>
                  <option value="DIGITAL">Digital (simulated)</option>
                </select>
              </label>
              <button disabled={action.busy || !bill.total} onClick={() => request('Bill')}>
                {visit.bill ? 'Update payment method' : 'Request bill'}
              </button>
              <small>
                {visit.bill
                  ? 'Awaiting staff confirmation.'
                  : 'Request after all dishes are served. This ends ordering.'}{' '}
                No money is transferred online.
              </small>
              <button className="outline" onClick={() => print()}>
                Print bill
              </button>
            </section>
          )}
          {help && (
            <Modal close={() => ask(false)} title="Call your waiter">
              {['Water', 'Cutlery', 'Tissues', 'Assistance', 'Extras', 'Cleaning', 'Bill'].map(
                (type) => {
                  const r = visit.requests.find((r) => r.type === type && r.status !== 'RESOLVED')
                  return (
                    <button
                      key={type}
                      className="soft"
                      disabled={!!r || action.busy}
                      onClick={() => (type === 'Bill' ? (ask(false), go('Bill')) : request(type))}
                    >
                      {type}
                      {r ? ' · ' + r.status.toLowerCase() : ''}
                    </button>
                  )
                },
              )}
            </Modal>
          )}
        </>
      )}
    </main>
  )
}
