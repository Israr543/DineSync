import { Pricing } from '@/features/marketing'
import { Brand } from '@/components/ui'
export default function Page() {
  return (
    <main className="wrap">
      <header>
        <Brand />
      </header>
      <Pricing />
    </main>
  )
}
