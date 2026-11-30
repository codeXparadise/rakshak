import { CategoryCasesBoard } from "@/components/responder/category-cases-board";
import { requireResponderSession } from "@/lib/auth";
import { getResponderDashboardData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function AnimalCasesPage() {
  await requireResponderSession();
  const { cases, dataWarning } = await getResponderDashboardData("animal");
  return (
    <CategoryCasesBoard
      category="animal"
      initialCases={cases}
      dataWarning={dataWarning}
    />
  );
}
