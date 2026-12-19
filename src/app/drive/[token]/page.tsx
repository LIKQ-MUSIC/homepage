import { DriveView } from '../_components/DriveView'

export default async function DrivePage({
  params,
  searchParams
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ band?: string }>
}) {
  const { token } = await params
  const { band } = await searchParams
  return (
    <DriveView
      token={token}
      band={typeof band === 'string' ? band : undefined}
    />
  )
}
