"use client";

import { Fragment } from "react";
import { usePathname } from "next/navigation";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { activeNavItem } from "./nav-config";

/** Friendly labels for trailing segments that aren't top-level nav items. */
const SEGMENT_LABELS: Record<string, string> = {
  new: "Nouveau",
  edit: "Édition",
};

function labelFor(segment: string): string {
  return (
    SEGMENT_LABELS[segment] ??
    segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, " ")
  );
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const root = activeNavItem(pathname);
  const segments = pathname.split("/").filter(Boolean);

  // Build a trail starting from the matched nav section, then any deeper segments.
  const rootSegment = root?.href.replace("/", "");
  const tail = rootSegment
    ? segments.slice(segments.indexOf(rootSegment) + 1)
    : segments.slice(1);

  const crumbs = [
    { label: root?.label ?? "LeadRadar", href: root?.href ?? "/dashboard" },
    ...tail.map((seg, i) => ({
      label: labelFor(seg),
      href: `${root?.href ?? ""}/${tail.slice(0, i + 1).join("/")}`,
    })),
  ];

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {crumbs.map((crumb, i) => {
          const isLast = i === crumbs.length - 1;
          return (
            <Fragment key={crumb.href}>
              <BreadcrumbItem>
                {isLast ? (
                  <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink href={crumb.href}>{crumb.label}</BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {!isLast && <BreadcrumbSeparator />}
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
