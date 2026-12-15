import { notFound, redirect } from 'next/navigation'
import { access } from '@/server/auth'
import { db } from '@/server/db'
import Operations from '@/features/operations'
export default async function Page({ params }: { params: Promise<{ area: string }> }) {
  const { area } = await params
  if (!['waiter', 'kitchen'].includes(area)) notFound()
  try {
    await access(db, undefined, area === 'waiter' ? 'floor' : 'kitchen', 'PROFESSIONAL')
  } catch {
    redirect('/login')
  }
  return <Operations kitchen={area === 'kitchen'} />
}
