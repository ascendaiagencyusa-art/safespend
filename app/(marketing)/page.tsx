import { SafeSpendLanding } from "@/components/marketing/safespend-landing"
import { buildMetadata } from "@/lib/metadata"

export const metadata = buildMetadata({ path: "/" })

export default function HomePage() {
  return <SafeSpendLanding />
}
