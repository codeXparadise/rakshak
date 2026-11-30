import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CaseDetailView } from "@/components/responder/case-detail-view";
import { Skeleton } from "@/components/ui/form-primitives";
import { requireResponderSession } from "@/lib/auth";
import { getCaseBundleByCode } from "@/lib/queries";

export const dynamic = "force-dynamic";

interface CasePageProps {
  params: Promise<{ caseCode: string }>;
}

export async function generateMetadata({
  params,
}: CasePageProps): Promise<Metadata> {
  const { caseCode } = await params;
  return {
    title: `Case ${decodeURIComponent(caseCode)}`,
  };
}

async function CaseLoader({ caseCode }: { caseCode: string }) {
  const bundle = await getCaseBundleByCode(decodeURIComponent(caseCode));
  if (!bundle) {
    notFound();
  }
  return <CaseDetailView bundle={bundle} />;
}

export default async function ResponderCaseDetailPage({
  params,
}: CasePageProps) {
  await requireResponderSession();
  const { caseCode } = await params;

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-[520px] w-full rounded-2xl" />
        </div>
      }
    >
      <CaseLoader caseCode={caseCode} />
    </Suspense>
  );
}
