import type { Metadata } from 'next'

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
    <div className="min-h-dvh bg-likq-paper font-seed text-likq-obsidian selection:bg-likq-beam6 selection:text-likq-ink print:bg-white">
      {children}
    </div>
  )
}
