import { redirect } from 'next/navigation'
import { identity } from '@/server/auth'
import Admin from '@/features/admin'
export default async function Page() {
  const u = await identity().catch(() => null)
  if (!u?.platform) redirect('/login')
  return <Admin />
}
