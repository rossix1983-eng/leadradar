"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { getToken, subscribeToken } from "@/lib/auth/token";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const token = useSyncExternalStore(
    subscribeToken,
    () => getToken(),
    () => null,
  );

  useEffect(() => {
    if (token === null) router.replace("/login");
  }, [token, router]);

  if (token === null) return null;
  return <>{children}</>;
}
