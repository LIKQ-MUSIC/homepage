import { Suspense } from 'react'
import { DriveView } from '../_components/DriveView'

export default async function DrivePage({
  params
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  return (
    <Suspense>
      <DriveView token={token} />
    </Suspense>
  )
}
