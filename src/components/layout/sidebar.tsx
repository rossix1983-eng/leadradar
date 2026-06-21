"use client";

import { useSyncExternalStore } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { BrandLogo } from "./brand-logo";
import { SidebarNav } from "./sidebar-nav";

const STORAGE_KEY = "leadradar:sidebar-collapsed";

// localStorage-backed collapse state read via useSyncExternalStore — the
// idiomatic way to subscribe to an external store without setState-in-effect.
const collapseListeners = new Set<() => void>();

function subscribeCollapse(callback: () => void): () => void {
  collapseListeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    collapseListeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

const getCollapseSnapshot = (): boolean =>
  localStorage.getItem(STORAGE_KEY) === "true";

// Server (and first client paint) renders the expanded rail.
const getCollapseServerSnapshot = (): boolean => false;

function setCollapsed(next: boolean): void {
  localStorage.setItem(STORAGE_KEY, String(next));
  collapseListeners.forEach((listener) => listener());
}

/**
 * Desktop sidebar: fixed left rail that toggles between a full panel (w-64) and
 * an icon rail (w-[68px]). The choice persists across sessions in localStorage.
 * Hidden below `md` — mobile uses the Sheet in the header instead.
 */
export function AppSidebar() {
  const collapsed = useSyncExternalStore(
    subscribeCollapse,
    getCollapseSnapshot,
    getCollapseServerSnapshot,
  );

  const toggle = () => setCollapsed(!collapsed);

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex",
        "transition-[width] duration-200 ease-out",
        collapsed ? "w-[68px]" : "w-64",
      )}
    >
      <div
        className={cn(
          "flex h-16 items-center border-b border-sidebar-border",
          collapsed ? "justify-center px-2" : "justify-between px-4",
        )}
      >
        <BrandLogo collapsed={collapsed} />
      </div>

      <div className="flex-1 overflow-y-auto py-4">
        <SidebarNav collapsed={collapsed} />
      </div>

      <div
        className={cn(
          "border-t border-sidebar-border p-3",
          collapsed && "flex justify-center",
        )}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size={collapsed ? "icon" : "sm"}
              onClick={toggle}
              aria-label={collapsed ? "Déplier le menu" : "Replier le menu"}
              aria-pressed={collapsed}
              className={cn(!collapsed && "w-full justify-start gap-2")}
            >
              {collapsed ? (
                <PanelLeftOpen className="size-[18px]" />
              ) : (
                <>
                  <PanelLeftClose className="size-[18px]" />
                  <span>Replier</span>
                </>
              )}
            </Button>
          </TooltipTrigger>
          {collapsed && <TooltipContent side="right">Déplier le menu</TooltipContent>}
        </Tooltip>
      </div>
    </aside>
  );
}
