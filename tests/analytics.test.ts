import { expect, it } from 'vitest'
import { avg, forecast, range } from '../src/server/analytics'
it('backtests on a held-out week and refuses sparse data', () => {
  const series = Array.from({ length: 28 }, (_, i) => ({
    date: '2026-01-' + String(i + 1).padStart(2, '0'),
    value: (i % 7) + 1,
  }))
  expect(forecast(series.slice(1))).toBeNull()
  expect(forecast(series)?.mae).toBe(0)
  expect(forecast(series)?.next.map((x) => x.value)).toEqual([1, 2, 3, 4, 5, 6, 7])
  expect(avg([])).toBeNull()
  expect(range(new URLSearchParams('from=2026-01-01&to=2026-01-01')).gte.toISOString()).toEqual(
    '2025-12-31T19:00:00.000Z',
  )
})
