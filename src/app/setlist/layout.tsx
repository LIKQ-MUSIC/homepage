import type { Metadata } from 'next'
import { lineSeed } from '@/fonts/lineSeed'
import { nunito } from '@/utils/font'

// Private working links shared in group chats: never indexed, never previewed as a page of the site.
export const metadata: Metadata = {
  title: 'Setlist',
  robots: { index: false, follow: false }
}

export default function SetlistLayout({
  children
}: {
  children: React.ReactNode
}) {
  return (
    // Loads its own faces so these pages do not depend on the root layout's.
    <div
      className={`${lineSeed.variable} ${nunito.variable} min-h-dvh bg-likq-paper font-seed text-likq-obsidian selection:bg-likq-beam6 selection:text-likq-ink print:bg-white`}
    >
      {children}
    </div>
  )
}
