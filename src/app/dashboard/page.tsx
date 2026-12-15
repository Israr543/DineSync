import { redirect } from 'next/navigation'
import { access } from '@/server/auth'
import { db } from '@/server/db'
import Dashboard from '@/features/dashboard'
export default async function Page() {
  try {
    await access(db)
  } catch {
    redirect('/login')
  }
  return <Dashboard />
}
