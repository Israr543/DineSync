import type { Metadata } from 'next'
import '@fontsource-variable/manrope'
import '@fontsource/dm-serif-display/latin-400.css'
import '@fontsource/dm-serif-display/latin-400-italic.css'
import './globals.css'
export const metadata: Metadata = {
  title: 'DineSync · Less waiting. More dining.',
  description: 'QR dining, kitchen tickets and restaurant management in one place.',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
import './dashboard/dashboard.css'
