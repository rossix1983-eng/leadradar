"use client";

import type { ReactNode } from "react";
import { useCurrentUser } from "@/lib/auth/use-current-user";

export function AdminOnly({
  children,
  fallback = null,
}: {
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { isAdmin } = useCurrentUser();
  if (!isAdmin) return <>{fallback}</>;
  return <>{children}</>;
}
