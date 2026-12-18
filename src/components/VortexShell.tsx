"use client";

import { useState } from "react";
import type { UserDTO } from "@/lib/types";
import { AuthScreen } from "./AuthScreen";
import { VortexDashboard } from "./VortexDashboard";

interface VortexShellProps {
  initialUser: UserDTO | null;
  isMobile: boolean;
  isLocalhost: boolean;
}

export function VortexShell({
  initialUser,
  isMobile,
  isLocalhost,
}: VortexShellProps) {
  const [user, setUser] = useState<UserDTO | null>(initialUser);

  if (!user) {
    return <AuthScreen onAuthenticated={(u) => setUser(u)} />;
  }

  return (
    <VortexDashboard
      user={user}
      isMobile={isMobile}
      isLocalhost={isLocalhost}
      onLogout={() => setUser(null)}
    />
  );
}
