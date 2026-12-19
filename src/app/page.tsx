import Marketing from '@/features/marketing'
export const dynamic = 'force-dynamic'
export default function Home() {
  return <Marketing demo={process.env.DEMO_MODE === 'true'} />
}
