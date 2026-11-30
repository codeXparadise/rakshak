import type { Metadata } from "next";
import { Suspense } from "react";
import { SafeZonesDirectory } from "@/components/responder/safe-zones-directory";
import { Skeleton } from "@/components/ui/form-primitives";
import { requireResponderSession } from "@/lib/auth";
import { copy } from "@/lib/copy";
import { getSafeZonesDirectory } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: copy.nav.safeZones,
  description:
    "Live regional directory of hospitals, trauma centers, police PCR stations, fire stations, and animal rescue hubs.",
};

async function SafeZonesLoader() {
  const safeZones = await getSafeZonesDirectory();
  return <SafeZonesDirectory safeZones={safeZones} />;
}

export default async function SafeZonesPage() {
  await requireResponderSession();
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-96 w-full rounded-2xl" />
        </div>
      }
    >
      <SafeZonesLoader />
    </Suspense>
  );
}
