import { getSessionUser } from "@/lib/auth";
import { getClientContext } from "@/lib/request-context";
import { VortexShell } from "@/components/VortexShell";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [user, clientContext] = await Promise.all([
    getSessionUser(),
    getClientContext(),
  ]);

  const initialUser = user
    ? {
        ...user,
        createdAt: user.createdAt.toISOString(),
      }
    : null;

  return (
    <VortexShell
      initialUser={initialUser}
      isMobile={clientContext.isMobile}
      isLocalhost={clientContext.isLocalhost}
    />
  );
}
