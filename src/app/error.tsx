'use client'
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="wrap section">
      <h1>Something went wrong.</h1>
      <p>Check your connection and try again.</p>
      <button onClick={reset}>Try again</button>
    </main>
  )
}
