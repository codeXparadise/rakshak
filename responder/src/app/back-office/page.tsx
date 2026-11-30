import { BackOfficeConsole } from "@/components/responder/back-office-console";
import { requireResponderSession } from "@/lib/auth";
import { getResponderDashboardData, getSafeZonesDirectory } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function BackOfficePage() {
  await requireResponderSession();
  const [{ cases }, zones] = await Promise.all([
    getResponderDashboardData(),
    getSafeZonesDirectory(),
  ]);

  const pendingAiCount = cases.filter((c) => !c.sosCase.ai_analyzed_at).length;

  return (
    <BackOfficeConsole
      initialZones={zones}
      pendingAiCount={pendingAiCount}
      totalCasesCount={cases.length}
    />
  );
}
