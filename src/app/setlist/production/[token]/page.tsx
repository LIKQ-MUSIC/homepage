import { ProductionView } from '../../_components/ProductionView'

export default async function SetlistProductionPage({
  params
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  return <ProductionView token={token} />
}
