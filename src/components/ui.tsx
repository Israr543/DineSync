'use client'
import { Dialog } from 'radix-ui'
import Link from 'next/link'
import { BellRing, ConciergeBell, LogOut, Minus, Plus, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { clock, money, titles } from '@/lib/core'
import type { guestData, board, menu } from '@/server/dining'
export type Visit = Awaited<ReturnType<typeof guestData>>
export type Board = Awaited<ReturnType<typeof board>>
export type MenuData = Awaited<ReturnType<typeof menu>>
export type Item = MenuData['categories'][number]['items'][number]
export type Ticket = Visit['visit']['orders'][number]
export const picture = (id: number) => '/food/' + id + '.webp'
export function Brand() {
  return (
    <Link href="/" className="brand">
      <span>
        <ConciergeBell size={23} />
      </span>
      DineSync
    </Link>
  )
}
export async function api<T = unknown>(url: string, body?: unknown): Promise<T> {
  const r = await fetch('/api/' + url, {
    cache: 'no-store',
    ...(body !== undefined
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  })
  const data = await r.json()
  if (!r.ok) {
    if (r.status === 401 && !url.startsWith('guest') && !url.startsWith('login'))
      window.location.replace(new URL('/login', window.location.origin).href)
    throw Error(data.error)
  }
  return data as T
}
export function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [toast, setToast] = useState('')
  const lock = useRef(false)
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(''), 3600)
      return () => clearTimeout(t)
    }
  }, [toast])
  async function run(fn: () => Promise<unknown>, msg = '') {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await fn()
      setToast(msg)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return {
    run,
    busy,
    error,
    setError,
    setToast,
    notice: (
      <>
        {error && (
          <button role="alert" className="toast error" onClick={() => setError('')}>
            {error} <X size={16} />
          </button>
        )}
        {toast && (
          <div className="toast" role="status">
            <BellRing size={17} />
            {toast}
          </div>
        )}
      </>
    ),
  }
}
export function useData<T>(url: string, interval = 0) {
  const [data, set] = useState<T>(),
    [failure, fail] = useState('')
  const version = useRef(0)
  const refresh = useCallback(async () => {
    const v = ++version.current
    try {
      const value = await api<T>(url)
      if (v === version.current) {
        set(value)
        fail('')
      }
    } catch (e) {
      if (v === version.current) fail((e as Error).message)
    }
  }, [url])
  useEffect(() => {
    set(undefined)
    if (!url) return
    void refresh()
    const timer = interval
      ? setInterval(() => {
          if (!document.hidden) void refresh()
        }, interval)
      : undefined
    return () => {
      clearInterval(timer)
    }
  }, [url, interval, refresh])
  return { data, refresh, failure }
}
export function Loading({ error }: { error?: string }) {
  return (
    <main className="wrap section">
      <Brand />
      {error ? (
        <div className="box">
          <p role="alert">{error}</p>
          <button onClick={() => location.reload()}>Retry</button> <Link href="/login">Sign in</Link>
        </div>
      ) : (
        <div role="status" aria-label="Loading" className="skeleton" />
      )}
    </main>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content aria-describedby={undefined} className="modal">
          <div className="row between">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close aria-label="Close" className="icon soft">
              <X size={19} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function Stepper({
  n,
  change,
  max = 20,
}: {
  n: number
  change: (v: number) => void
  max?: number
}) {
  return (
    <div className="stepper">
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={n <= 1}
        onClick={() => change(n - 1)}
      >
        <Minus size={15} />
      </button>
      <b>{n}</b>
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={n >= max}
        onClick={() => change(n + 1)}
      >
        <Plus size={15} />
      </button>
    </div>
  )
}
export function Totals({
  bill,
}: {
  bill: { subtotal: number; tax: number; service: number; total: number }
}) {
  return (
    <div className="totals">
      {(['subtotal', 'tax', 'service', 'total'] as const).map((k) => (
        <div className="row between" key={k}>
          <span>{k}</span>
          <strong>{money(bill[k])}</strong>
        </div>
      ))}
    </div>
  )
}
export function Lines({ order }: { order: Ticket }) {
  return (
    <>
      {order.items.map((i) => (
        <div className="line" key={i.id}>
          <b>
            {i.quantity} × {i.name}
          </b>
          <small>{i.modifiers.map((m) => m.name).join(' · ')}</small>
          {i.notes && <em>{i.notes}</em>}
        </div>
      ))}
      {order.notes && <p className="note">{order.notes}</p>}
    </>
  )
}
export function Receipt({ orders }: { orders: Ticket[] }) {
  return (
    <section>
      {orders
        .filter((o) => o.status !== 'CANCELLED')
        .map((o) => (
          <details key={o.id} open>
            <summary>
              #{o.number} · {clock(o.createdAt)} · {titles[o.status]} · {money(o.total)}
            </summary>
            <Lines order={o} />
          </details>
        ))}
    </section>
  )
}
export function Logout() {
  return (
    <button
      title="Sign out"
      className="soft icon"
      aria-label="Sign out"
      onClick={async () => {
        await api('logout', {})
        window.location.replace(new URL('/login', window.location.origin).href)
      }}
    >
      <LogOut size={18} />
    </button>
  )
}
export function BranchSelect({
  data,
  set,
}: {
  data: Pick<Board, 'branch' | 'branches'>
  set: (v: string) => void
}) {
  return (
    <select aria-label="Branch" value={data.branch.id} onChange={(e) => set(e.target.value)}>
      {data.branches.map((x) => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    </select>
  )
}
