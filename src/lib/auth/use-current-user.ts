"use client";

import { useEffect, useState } from "react";
import { apiBaseUrl, apiFetch } from "@/lib/data/http/http";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  tier: "admin" | "manager" | "member";
  twoFactorEnabled: boolean;
};

const MOCK_ADMIN: CurrentUser = {
  id: "usr-001",
  name: "Sarah Lemoine",
  email: "sarah.lemoine@leadradar.io",
  role: "Admin",
  tier: "admin",
  twoFactorEnabled: false,
};

export function useCurrentUser(): { user: CurrentUser | null; isAdmin: boolean } {
  const [user, setUser] = useState<CurrentUser | null>(() =>
    apiBaseUrl() ? null : MOCK_ADMIN,
  );

  useEffect(() => {
    if (!apiBaseUrl()) return;
    let active = true;
    apiFetch<CurrentUser>("/auth/me")
      .then((u) => active && setUser(u))
      .catch(() => active && setUser(null));
    return () => {
      active = false;
    };
  }, []);

  return { user, isAdmin: user?.tier === "admin" };
}
