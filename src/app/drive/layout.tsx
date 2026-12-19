import type { Metadata } from 'next'
import { lineSeed } from '@/fonts/lineSeed'
import { nunito } from '@/utils/font'

// Private links: never indexed, never previewed as a page of the site.
export const metadata: Metadata = {
  title: 'Drive',
  robots: { index: false, follow: false },
  // A link pasted in chat must not leak its token to the next site through Referer.
  referrer: 'no-referrer'
}

export default function DriveLayout({
  children
}: {
  children: React.ReactNode
}) {
  return (
    <div
      className={`${lineSeed.variable} ${nunito.variable} min-h-dvh bg-likq-paper font-seed text-likq-obsidian selection:bg-likq-beam6 selection:text-likq-ink`}
    >
      {children}
    </div>
  )
}
