'use client'
import { useState, useSyncExternalStore } from 'react'
import { useForm } from 'react-hook-form'
import { Brand, api, useAction } from '@/components/ui'
export default function Login() {
  const { register, handleSubmit } = useForm<{ email: string; password: string; next: string }>()
  const [reset, setReset] = useState(false)
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
  const a = useAction()
  return (
    <main className="signin">
      <section>
        <Brand />
        <form
          method="post"
          className="stack"
          onSubmit={handleSubmit((data) =>
            a.run(async () => {
              if (reset) {
                await api('password', { current: data.password, next: data.next })
                setReset(false)
                a.setToast('Password changed. Sign in again.')
                return
              }
              const r = await api<{ path: string; reset: boolean }>('login', data)
              if (r.reset) setReset(true)
              else location.assign(r.path)
            }),
          )}
        >
          <h1>{reset ? 'Choose a password' : 'Welcome back'}</h1>
          <p>Sign in to your DineSync workspace.</p>
          <label>
            Work email
            <input
              disabled={!hydrated}
              type="email"
              required
              autoComplete="username"
              {...register('email')}
            />
          </label>
          <label>
            {reset ? 'Temporary password' : 'Password'}
            <input
              disabled={!hydrated}
              type="password"
              required
              autoComplete="current-password"
              {...register('password')}
            />
          </label>
          {reset && (
            <label>
              New password
              <input type="password" minLength={12} required {...register('next')} />
            </label>
          )}
          <button disabled={!hydrated || a.busy}>{reset ? 'Change password' : 'Sign in'}</button>
        </form>
        {a.notice}
      </section>
      <div className="loginPhoto" />
    </main>
  )
}
