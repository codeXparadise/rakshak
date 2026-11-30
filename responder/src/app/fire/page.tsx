import { CategoryCasesBoard } from "@/components/responder/category-cases-board";
import { requireResponderSession } from "@/lib/auth";
import { getResponderDashboardData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function FireCasesPage() {
  await requireResponderSession();
  const { cases, dataWarning } = await getResponderDashboardData("fire");
  return (
    <CategoryCasesBoard
      category="fire"
      initialCases={cases}
      dataWarning={dataWarning}
    />
  );
}
