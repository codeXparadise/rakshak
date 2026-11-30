import { ProfileManager } from "@/components/responder/profile-manager";
import { requireResponderSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  await requireResponderSession();
  return <ProfileManager />;
}
