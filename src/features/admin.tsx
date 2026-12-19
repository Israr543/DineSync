'use client'
import { useState } from 'react'
import { Brand, Logout, api, useAction, useData, Loading, Modal } from '@/components/ui'
import { clock, day, money } from '@/lib/core'
import type { platform } from '@/server/management'
import { Stats } from './overview'
export default function Admin() {
  const { data: d, failure, refresh } = useData<Awaited<ReturnType<typeof platform>>>('admin/platform')
  const a = useAction(),
    [open, show] = useState(false)
  if (!d) return <Loading error={failure} />
  const save = (action: string, body: object) =>
    a.run(async () => {
      await api('admin/' + action, body)
      show(false)
      await refresh()
    }, 'Saved')
  const plans = d.plans.map((p) => (
    <option key={p.id} value={p.code}>
      {p.code} · {money(p.monthly)}/month
    </option>
  ))
  return (
    <main className="wrap ops stack">
      {a.notice}
      <header className="row between">
        <Brand />
        <Logout />
      </header>
      <div className="row between wraprow">
        <h1>Platform administration</h1>
        <button onClick={() => show(true)}>New restaurant</button>
      </div>
      <Stats
        items={[
          ['Restaurants', d.restaurants.length],
          [
            'Active subscriptions',
            d.restaurants
              .filter((r) => r.active)
              .flatMap((r) => r.branches)
              .filter((b) => b.subscription?.status === 'ACTIVE').length,
          ],
          ['Orders', d.orders],
          ['Recent demo requests', d.leads.length],
        ]}
      />
      <p>Demonstration plan activation only. No recurring payments are collected.</p>
      {d.restaurants.map((r) => (
        <article className="box stack" key={r.id}>
          <div className="row between">
            <h2>{r.name}</h2>
            <button
              className="soft"
              onClick={() => {
                if (confirm('Change access for all branches?'))
                  save('activate', { id: r.id, active: !r.active })
              }}
            >
              {r.active ? 'Suspend' : 'Reactivate'}
            </button>
          </div>
          {r.branches.map((b) => (
            <form
              className="row between wraprow"
              key={b.id}
              onSubmit={(e) => {
                e.preventDefault()
                save('plan', { id: b.id, ...Object.fromEntries(new FormData(e.currentTarget)) })
              }}
            >
              <div>
                <b>{b.name}</b>
                <small>
                  {b._count.tables} tables{' '}
                  {b.subscription?.requested && ' · Requested ' + b.subscription.requested}
                </small>
              </div>
              <select aria-label="Plan" name="plan" defaultValue={b.subscription?.plan}>
                {plans}
              </select>
              <select
                aria-label="Subscription status"
                name="status"
                defaultValue={b.subscription?.status}
              >
                <option>ACTIVE</option>
                <option>PAUSED</option>
              </select>
              <button>Apply plan</button>
            </form>
          ))}
        </article>
      ))}
      <h2>Demo requests</h2>
      {!d.leads.length && <p>No requests yet.</p>}
      {d.leads.map((l) => (
        <article key={l.id} className="box">
          <b>
            {l.restaurant} · {l.name}
          </b>
          <p>
            {l.email} · {day(l.createdAt)} {clock(l.createdAt)}
          </p>
        </article>
      ))}
      {open && (
        <Modal title="Onboard restaurant" close={() => show(false)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              save('restaurant', Object.fromEntries(new FormData(e.currentTarget)))
            }}
          >
            {['name', 'branch', 'owner', 'email', 'password'].map((k, i) => (
              <label key={k}>
                {['Restaurant', 'Branch', 'Owner', 'Owner email', 'Temporary password'][i]}
                <input
                  required
                  name={k}
                  type={i === 4 ? 'password' : i === 3 ? 'email' : 'text'}
                  minLength={i === 4 ? 12 : 1}
                />
              </label>
            ))}
            <select aria-label="Plan" name="plan">
              {plans}
            </select>
            <button disabled={a.busy}>Create restaurant</button>
          </form>
        </Modal>
      )}
    </main>
  )
}
