import { DemoBanner } from "@/components/admin/demo-banner" // module:admin
import { PageContent, PageHeader } from "@/components/dashboard/page-header"
import { SafeSpendSimulator } from "@/components/dashboard/safespend-simulator"
import { getActiveOrganization } from "@/lib/auth/session"
import { isFeatureEnabled } from "@/lib/features/resolve" // module:admin
import { buildMetadata } from "@/lib/metadata"
import { getViewRole, isDemoMode } from "@/modules/admin/preview" // module:admin
import { getBillingViewer } from "@/modules/billing/viewer" // module:billing

export const metadata = buildMetadata({
  title: "SafeSpend",
  noIndex: true,
})

export default async function DashboardPage() {
  const { session } = await getActiveOrganization()

  let isPro = false
  // module:billing start
  const viewer = await getBillingViewer()
  isPro =
    viewer.signedIn &&
    (viewer.adminAccess || viewer.subscription !== null)
  // module:billing end

  // module:admin start
  const showDemoBanner = isDemoMode() && (await isFeatureEnabled("admin"))
  const viewRole = await getViewRole(session)
  // module:admin end

  return (
    <PageContent>
      {/* module:admin start */}
      {showDemoBanner && <DemoBanner role={viewRole} />}
      {/* module:admin end */}
      <PageHeader
        title={`Welcome back, ${session.user.name.split(" ")[0]}`}
        description="See what you can afford before you buy it."
      />

      <SafeSpendSimulator isPro={isPro} />
    </PageContent>
  )
}
