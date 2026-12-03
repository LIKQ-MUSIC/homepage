import { BandPicker } from '../_components/BandPicker'

export default async function SetlistEventPage({
  params
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  return <BandPicker token={token} />
}
