import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'EduMind — AI Adaptive Learning',
  description: 'Personalized learning powered by Bayesian Knowledge Tracing and AI',
  keywords: ['education', 'AI', 'adaptive learning', 'Kenya', 'CBC'],
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#2563eb',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
