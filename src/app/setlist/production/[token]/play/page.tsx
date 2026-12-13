import { PlayerView } from '../../../_components/PlayerView'

export default async function SetlistPlayerPage({
  params
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  return <PlayerView token={token} />
}
