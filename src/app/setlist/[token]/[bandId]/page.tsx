import { BandEditor } from '../../_components/BandEditor'

export default async function SetlistBandPage({
  params
}: {
  params: Promise<{ token: string; bandId: string }>
}) {
  const { token, bandId } = await params
  return <BandEditor token={token} bandId={bandId} />
}
