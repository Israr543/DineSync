import Customer from '@/features/customer'
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <Customer qr={(await params).token} />
}
