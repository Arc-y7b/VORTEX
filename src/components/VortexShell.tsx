"use client";

import { useState } from "react";
import type { UserDTO } from "@/lib/types";
import { AuthScreen } from "./AuthScreen";
import { VortexDashboard } from "./VortexDashboard";

export function VortexShell({ initialUser }: { initialUser: UserDTO | null }) {
  const [user, setUser] = useState<UserDTO | null>(initialUser);

  if (!user) {
    return <AuthScreen onAuthenticated={(u) => setUser(u)} />;
  }

  return <VortexDashboard user={user} onLogout={() => setUser(null)} />;
}
