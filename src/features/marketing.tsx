'use client'
import Link from 'next/link'
import { useState } from 'react'
import { motion } from 'motion/react'
import {
  ChartNoAxesCombined,
  Check,
  ChefHat,
  CirclePlay,
  Clock3,
  Menu,
  QrCode,
  ReceiptText,
  Utensils,
} from 'lucide-react'
import { api, Brand, Modal, useAction } from '@/components/ui'
import { appVersion } from '@/config/version'
const features = [
  [
    QrCode,
    'Scan & order',
    'Guests open the menu at their table, choose extras and send an order without downloading an app.',
  ],
  [
    ChefHat,
    'Prepare & serve',
    'Waiters check each order. The kitchen sees every preference on a ticket and signals when the food is ready.',
  ],
  [
    ReceiptText,
    'Settle the bill',
    'Guests see every charge, split the bill equally and choose how to pay. Staff confirm settlement at the table.',
  ],
  [
    ChartNoAxesCombined,
    'Plan the next shift',
    'Compare settled sales, spot busy hours and see which dishes guests come back for.',
  ],
] as const
export function Pricing() {
  return (
    <section id="pricing" className="section">
      <small className="eyebrow">Pricing</small>
      <h2>Room to grow.</h2>
      <p>Monthly pricing in PKR, per branch.</p>
      <div className="grid3">
        {['Starter', 'Professional', 'Premium'].map((p, i) => (
          <article key={p} className={'box stack ' + (i === 1 ? 'dark' : '')}>
            <h3>{p}</h3>
            <h2>PKR {['2,999', '5,999', '9,999'][i]}</h2>
            {[
              ['Digital menu & QR orders', 'Basic dashboard', 'Table management'],
              ['Everything in Starter', 'Kitchen & waiter displays', 'Billing & guest feedback'],
              ['Everything in Professional', 'Analytics & demand forecasts', 'Multi-branch management'],
            ][i].map((x) => (
              <div className="row" key={x}>
                <Check size={17} />
                {x}
              </div>
            ))}
            <Link className="btn lime" href="/#request">
              Request a demo
            </Link>
          </article>
        ))}
      </div>
    </section>
  )
}
export default function Marketing({ demo }: { demo: boolean }) {
  const [menu, toggle] = useState(false),
    [open, show] = useState(false),
    [sent, done] = useState(false),
    a = useAction()
  return (
    <main className="marketing">
      <div className="wrap">
        <header className="row between">
          <Brand />
          <nav className={'row links ' + (menu ? 'expanded' : '')} onClick={() => toggle(false)}>
            <a href="#how">How it works</a>
            <a href="#features">Features</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="row">
            <Link href="/login" className="loginlink">
              Log in
            </Link>
            <button className="topcta" onClick={() => show(true)}>
              Request a demo
            </button>
            <button aria-label="Menu" className="hamburger icon soft" onClick={() => toggle(!menu)}>
              <Menu />
            </button>
          </div>
        </header>
        <section className="hero">
          <div className="heroText">
            <div className="eyebrow">
              <span className="rule" /> Less waiting. More dining.
            </div>
            <h1>
              The smarter
              <br />
              way to run your
              <br />
              <i>restaurant.</i>
            </h1>
            <p>
              Connect customers, waiters, kitchens and management through one seamless digital dining
              experience.
            </p>
            <div className="row wraprow">
              <button onClick={() => show(true)}>Request a demo</button>
              <a href={demo ? '/demo' : '#how'} className="row play">
                <CirclePlay size={23} />
                {demo ? 'Try live demo' : 'How it works'}
              </a>
            </div>
          </div>
          <div className="scene">
            <img
              fetchPriority="high"
              alt="Restaurant server carrying freshly grilled chicken and basil pizza"
              src="/service.webp"
            />
            <motion.div
              initial={{ y: 8 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.5 }}
              className="miniTicket"
              aria-label="Example kitchen ticket"
            >
              <div className="row">
                <span className="ticketicon">
                  <ChefHat size={21} />
                </span>
                <div>
                  <b>Table 08</b>
                  <small>Order #1042</small>
                </div>
                <span className="badge">
                  <Check size={14} /> Ready
                </span>
              </div>
              <hr />
              <div className="row">
                <img alt="" src="/food/3.webp" />
                <div>
                  <b>Chicken tikka</b>
                  <small>1 × Regular · Medium</small>
                </div>
              </div>
            </motion.div>
          </div>
        </section>
        <section id="how" className="section">
          <small className="eyebrow">How it works</small>
          <h2>From first scan to final bill.</h2>
          <p>
            Skip the wait for a printed menu. Keep special requests out of the telephone game between
            tables and the kitchen.
          </p>
          <div className="steps">
            {features.map(([Icon, title, copy]) => (
              <div key={title}>
                <Icon />
                <h3>{title}</h3>
                <p>{copy}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section id="features" className="dark">
        <div className="wrap section split">
          <div>
            <small className="eyebrow">For restaurants & cafés</small>
            <h2>One view of the dining room.</h2>
            <p>
              Manage the lunch rush at a neighbourhood café or coordinate service across branches in
              Islamabad and Rawalpindi. Update a dish once and every table sees the change.
            </p>
            <Link className="btn lime" href="/pricing">
              Explore plans
            </Link>
          </div>
          <div className="preview">
            <div className="row between">
              <b>Dining floor</b>
              <small>Example view</small>
            </div>
            <div className="tables">
              {[
                'Available',
                'Preparing',
                'Ready to serve',
                'Bill requested',
                'Occupied',
                'Available',
              ].map((x, i) => (
                <div className="tableCard active" key={i}>
                  <Utensils size={17} />
                  <b>Table 0{i + 1}</b>
                  <small>{x}</small>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      <div className="wrap">
        <Pricing />
        <section id="faq" className="section split">
          <h2>Good to know.</h2>
          <div>
            {[
              [
                'Do guests need an account?',
                'No. Scanning the table QR opens the menu in their browser.',
              ],
              [
                'Can staff still take orders?',
                'Yes. A waiter can open a table and enter a dish directly from the floor view.',
              ],
              [
                'Does DineSync process payments?',
                'The demo records cash and simulated card or digital payments after staff confirmation. It never collects card details.',
              ],
              [
                'How much time will it save?',
                'We aim to reduce avoidable ordering and billing waits to 2–5 minutes. That target still needs testing in restaurants.',
              ],
            ].map(([q, x]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{x}</p>
              </details>
            ))}
          </div>
        </section>
        <section id="request" className="section split">
          <h2>See DineSync in service.</h2>
          <button onClick={() => show(true)}>
            <Clock3 size={18} />
            Request a demo
          </button>
        </section>
        <footer className="row between wraprow">
          <Brand />
          <span>© DineSync · Pakistan</span>
          <small>App Version: {appVersion}</small>
        </footer>
      </div>
      {open && (
        <Modal title="Request a demo" close={() => show(false)}>
          {sent ? (
            <p>Thank you. Your request has been received.</p>
          ) : (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                const body = Object.fromEntries(new FormData(e.currentTarget))
                void a.run(async () => {
                  await api('demo', body)
                  done(true)
                })
              }}
            >
              <label>
                Your name
                <input name="name" required minLength={2} />
              </label>
              <label>
                Restaurant or café
                <input name="restaurant" minLength={2} required />
              </label>
              <label>
                Work email
                <input name="email" type="email" required />
              </label>
              <button disabled={a.busy}>Send request</button>
            </form>
          )}
        </Modal>
      )}
      {a.notice}
    </main>
  )
}
