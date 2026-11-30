import { CategoryCasesBoard } from "@/components/responder/category-cases-board";
import { requireResponderSession } from "@/lib/auth";
import { getResponderDashboardData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function AllCasesPage() {
  await requireResponderSession();
  const { cases, dataWarning } = await getResponderDashboardData();
  return <CategoryCasesBoard initialCases={cases} dataWarning={dataWarning} />;
}
