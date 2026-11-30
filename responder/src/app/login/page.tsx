import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OperatorLoginForm } from "@/components/responder/operator-login-form";
import { Skeleton } from "@/components/ui/form-primitives";
import { getAuthenticatedResponder } from "@/lib/auth";
import { copy } from "@/lib/copy";
import { getSafeZonesDirectory } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: copy.login.title,
  description: copy.login.subtitle,
};

async function LoginLoader() {
  const existingSession = await getAuthenticatedResponder();
  if (existingSession) {
    redirect("/");
  }
  const safeZones = await getSafeZonesDirectory();
  return <OperatorLoginForm safeZones={safeZones} />;
}

export default function ResponderLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-12">
          <Skeleton className="h-[480px] w-full rounded-2xl" />
        </div>
      }
    >
      <LoginLoader />
    </Suspense>
  );
}
