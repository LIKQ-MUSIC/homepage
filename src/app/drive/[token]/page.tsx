import { Suspense } from 'react'
import { DriveView } from '../_components/DriveView'
import { earlyKey } from '../_lib/api'

// Safe inside a <script>: no "</script>" can close it early.
const js = (v: string) => JSON.stringify(v).replace(/</g, '\\u003c')

export default async function DrivePage({
  params,
  searchParams
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ band?: string | string[] }>
}) {
  const { token } = await params
  const { band } = await searchParams
  const view = typeof band === 'string' ? band : 'none'
  const api = process.env.NEXT_PUBLIC_GATEWAY_API_URL || 'http://localhost:3002'
  const url = `${api}/drive/${encodeURIComponent(token)}?band=${encodeURIComponent(view)}`
  return (
    <>
      {/* The folder starts loading with the HTML, a second before the page's scripts would ask. */}
      <script
        dangerouslySetInnerHTML={{
          // Marked handled at once: an unused or failed early request is no console error.
          __html: `(function(){var p=fetch(${js(url)}).then(function(r){return r.ok?r.json():Promise.reject(r.status)});p.catch(function(){});window.__driveEarly={key:${js(earlyKey(token, view))},p:p}})()`
        }}
      />
      <Suspense>
        <DriveView token={token} />
      </Suspense>
    </>
  )
}
