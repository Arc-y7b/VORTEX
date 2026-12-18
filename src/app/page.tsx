import { getSessionUser } from "@/lib/auth";
import { VortexShell } from "@/components/VortexShell";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  const initialUser = user
    ? {
        ...user,
        createdAt: user.createdAt.toISOString(),
      }
    : null;

  return <VortexShell initialUser={initialUser} />;
}
