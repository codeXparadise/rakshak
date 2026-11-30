import { Suspense } from "react";
import { LiveDashboard } from "@/components/responder/live-dashboard";
import { Skeleton } from "@/components/ui/form-primitives";
import { requireResponderSession } from "@/lib/auth";
import { getResponderDashboardData } from "@/lib/queries";

export const dynamic = "force-dynamic";

async function DashboardLoader() {
  const { cases, safeZones, dataWarning } = await getResponderDashboardData();
  return (
    <LiveDashboard
      initialCases={cases}
      safeZones={safeZones}
      dataWarning={dataWarning}
    />
  );
}

export default async function ResponderHomePage() {
  await requireResponderSession();
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-96 w-full rounded-2xl" />
        </div>
      }
    >
      <DashboardLoader />
    </Suspense>
  );
}
