"use client";

import type { ReactNode } from "react";
import {
  BriefcaseBusiness,
  CalendarCheck,
  CalendarClock,
  LayoutDashboard,
  Scale,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Users,
  Wrench,
} from "lucide-react";
import { PortalShell, type NavGroup } from "@/shared/ui/portal-shell";
import type { OrganizationMembership } from "../contracts/organization";
import { OrgSwitcher } from "./org-switcher";

export function buildOrgNavGroups(orgType?: string | null): NavGroup[] {
  const supportsCommerce = orgType === "COMMERCE" || orgType === "BOTH";
  const supportsService = orgType !== "COMMERCE";

  const groups: NavGroup[] = [
    {
      id: "overview",
      label: "Tổng quan",
      icon: LayoutDashboard,
      defaultHref: "/org",
      items: [{ href: "/org", label: "Tổng quan", icon: LayoutDashboard }],
    },
  ];

  if (supportsService) {
    groups.push(
      {
        id: "service-ops",
        label: "Vận hành dịch vụ",
        icon: CalendarCheck,
        defaultHref: "/org/operations",
        items: [
          {
            href: "/org/operations",
            label: "Yêu cầu & Lịch hẹn",
            icon: CalendarCheck,
          },
          {
            href: "/org/dispatch",
            label: "Điều phối",
            icon: CalendarClock,
          },
        ],
      },
      {
        id: "workforce",
        label: "Nhân sự & Lịch làm việc",
        icon: Users,
        defaultHref: "/org/workforce",
        items: [
          {
            href: "/org/workforce",
            label: "Đội ngũ & Lịch trực",
            icon: Users,
          },
        ],
      },
      {
        id: "catalog",
        label: "Danh mục & Năng lực",
        icon: Wrench,
        defaultHref: "/org/services",
        items: [
          {
            href: "/org/services",
            label: "Dịch vụ & Chứng chỉ",
            icon: Wrench,
          },
        ],
      }
    );
  }

  if (supportsCommerce) {
    groups.push({
      id: "commerce",
      label: "Thương mại",
      icon: ShoppingBag,
      defaultHref: "/org/commerce",
      items: [
        {
          href: "/org/commerce",
          label: "Đơn hàng & Sản phẩm",
          icon: ShoppingBag,
        },
      ],
    });
  }

  groups.push(
    {
      id: "after-sales",
      label: "Hậu mãi & Bảo hành",
      icon: ShieldCheck,
      defaultHref: "/org/warranties",
      items: [
        {
          href: "/org/warranties",
          label: "Bảo hành điện tử",
          icon: ShieldCheck,
        },
        {
          href: "/org/reviews",
          label: "Đánh giá khách hàng",
          icon: Star,
        },
        {
          href: "/org/disputes",
          label: "Khiếu nại & Tranh chấp",
          icon: Scale,
        },
      ],
    },
    {
      id: "organization",
      label: "Tổ chức",
      icon: BriefcaseBusiness,
      defaultHref: "/org/settings",
      items: [
        {
          href: "/org/settings",
          label: "Cài đặt tổ chức",
          icon: Settings,
        },
      ],
    }
  );

  return groups;
}

export function OrgShell({
  userEmail,
  memberships,
  activeOrganization,
  children,
}: {
  userEmail: string;
  memberships: OrganizationMembership[];
  activeOrganization: OrganizationMembership;
  children: ReactNode;
}) {
  const navGroups = buildOrgNavGroups(activeOrganization.type);
  return (
    <PortalShell
      portalTitle="HomeCare Partner"
      portalBadge="ORGANIZATION"
      userEmail={userEmail}
      navGroups={navGroups}
      headerSlot={
        <OrgSwitcher
          memberships={memberships}
          activeOrganization={activeOrganization}
        />
      }
    >
      {children}
    </PortalShell>
  );
}
