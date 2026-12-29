import React, { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Settings,
  ShoppingCart,
  Tag,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";

export type AdminSectionKey =
  | "dashboard"
  | "inventory"
  | "orders"
  | "quotes"
  | "coupons"
  | "customers"
  | "seo"
  | "audit"
  | "settings";

export const ADMIN_NAV_ITEMS: Array<{
  key: AdminSectionKey;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  group: "Operations" | "Commerce" | "Platform";
}> = [
  { key: "dashboard", label: "Dashboard", href: "/admin", icon: LayoutDashboard, group: "Operations" },
  { key: "inventory", label: "Inventory & Catalog", href: "/admin/inventory", icon: Boxes, group: "Operations" },
  { key: "orders", label: "Orders (OMS)", href: "/admin/orders", icon: ShoppingCart, group: "Operations" },
  { key: "quotes", label: "B2B Quotes", href: "/admin/quotes", icon: FileSpreadsheet, group: "Operations" },
  { key: "coupons", label: "Coupons", href: "/admin/coupons", icon: Tag, group: "Commerce" },
  { key: "customers", label: "Customers", href: "/admin/customers", icon: Users, group: "Commerce" },
  { key: "seo", label: "SEO & AI Snippets", href: "/admin/seo", icon: Globe, group: "Platform" },
  { key: "audit", label: "Audit Trail", href: "/admin/audit", icon: Activity, group: "Platform" },
  { key: "settings", label: "Store Settings", href: "/admin/settings", icon: Settings, group: "Platform" },
];

export function AdminShell({
  activeSection,
  title,
  subtitle,
  actions,
  children,
}: {
  activeSection: AdminSectionKey;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, loading, logout } = useAuth();
  const [, setLocation] = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const isAdmin = user?.role === "admin";
  const summaryQuery = trpc.admin.dashboard.useQuery(undefined, {
    enabled: isAdmin,
    staleTime: 30_000,
  });

  const openAlertsCount = summaryQuery.data?.kpis.lowStockCount ?? 0;
  const openQuotesCount = summaryQuery.data?.kpis.openQuotes ?? 0;
  const unfulfilledCount = summaryQuery.data?.kpis.unfulfilledOrders ?? 0;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F2E8] flex items-center justify-center p-6">
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-8 max-w-md w-full text-center space-y-3">
          <p className="text-xs uppercase tracking-[0.14em] text-[#A34F2A] font-semibold">
            Okoboji Operations Console
          </p>
          <p className="text-sm text-[#62584E]">Verifying administrator session…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F7F2E8] flex items-center justify-center p-6">
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-8 max-w-md w-full space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="studio-rule" />
              <span className="text-xs uppercase tracking-[0.14em] text-[#A34F2A] font-semibold">
                Restricted Backend
              </span>
            </div>
            <h1 className="font-editorial text-3xl text-[#211E1B]">Okoboji Admin Console</h1>
            <p className="text-sm text-[#62584E]">
              Sign in with your administrator account to manage machinery inventory, metadata,
              orders, B2B quotes, on-site SEO, and live store settings.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => startLogin()}
              className="studio-btn-primary w-full"
            >
              Sign in to Admin Console
            </button>
            <Link href="/" className="studio-btn-outline w-full text-center">
              Return to Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#F7F2E8] flex items-center justify-center p-6">
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-8 max-w-md w-full space-y-5">
          <div className="flex items-center gap-3 text-[#9A2C22]">
            <Lock className="w-6 h-6" />
            <h1 className="font-editorial text-2xl text-[#211E1B]">Administrator role required</h1>
          </div>
          <p className="text-sm text-[#62584E]">
            You are signed in as <strong className="text-[#211E1B]">{user.name || user.email}</strong>{" "}
            (<span className="uppercase text-xs">{user.role}</span>). Backend operations require an
            administrator account.
          </p>
          <div className="flex gap-3">
            <Link href="/" className="studio-btn-primary flex-1 text-center">
              Return to Storefront
            </Link>
            <button type="button" onClick={logout} className="studio-btn-outline">
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const getBadge = (key: AdminSectionKey) => {
    if (key === "inventory" && openAlertsCount > 0) return openAlertsCount;
    if (key === "orders" && unfulfilledCount > 0) return unfulfilledCount;
    if (key === "quotes" && openQuotesCount > 0) return openQuotesCount;
    return null;
  };

  const renderSidebarNav = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-[#342F2B] flex items-center justify-between">
        <Link href="/admin" className="flex items-center gap-3">
          <div className="w-8 h-8 bg-[#A34F2A] text-[#FFFCF6] flex items-center justify-center font-editorial text-lg font-bold">
            O
          </div>
          <div>
            <p className="text-sm font-semibold tracking-wide text-[#F7F2E8] leading-none">
              OKOBOJI
            </p>
            <p className="text-[0.68rem] uppercase tracking-[0.14em] text-[#B9AEA2] mt-1">
              Operations Backend
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-[#D8CABB] hover:text-white"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Admin navigation">
        {(["Operations", "Commerce", "Platform"] as const).map(group => (
          <div key={group}>
            <p className="px-2.5 mb-2 text-[0.68rem] uppercase tracking-[0.16em] text-[#8F8478] font-semibold">
              {group}
            </p>
            <ul className="space-y-1">
              {ADMIN_NAV_ITEMS.filter(item => item.group === group).map(item => {
                const Icon = item.icon;
                const active = activeSection === item.key;
                const badge = getBadge(item.key);
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() => {
                        setLocation(item.href);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2.5 text-sm rounded-[2px] transition-colors ${
                        active
                          ? "bg-[#A34F2A] text-[#FFFCF6] font-medium"
                          : "text-[#D8CABB] hover:bg-[#2F2A26] hover:text-[#FFFCF6]"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {badge !== null && (
                        <span
                          className={`px-1.5 py-0.5 text-[0.68rem] font-semibold tabular-nums rounded-[2px] ${
                            active
                              ? "bg-[#FFFCF6]/20 text-[#FFFCF6]"
                              : "bg-[#3A342F] text-[#F7F2E8]"
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-[#342F2B] space-y-2.5">
        <Link
          href="/"
          className="flex items-center justify-between px-3 py-2 text-xs font-medium text-[#D8CABB] hover:text-white border border-[#3E3833] hover:border-[#A34F2A] rounded-[2px] transition-colors"
        >
          <span>View Live Storefront</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#F7F2E8] truncate">{user.name || "Admin"}</p>
            <p className="text-[0.68rem] text-[#9A8F83] truncate">
              {user.email || "Administrator"}
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            className="p-2 text-[#B9AEA2] hover:text-[#FFFCF6] transition-colors"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F2E8] text-[#211E1B] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 bg-[#211E1B] sticky top-0 h-screen">
        {renderSidebarNav()}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#211E1B]/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] bg-[#211E1B] h-full">
            {renderSidebarNav()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-[#FFFCF6]/95 backdrop-blur-sm border-b border-[#D8CABB]">
          <div className="px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 -ml-2 text-[#211E1B] hover:text-[#A34F2A]"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="studio-rule" />
                  <span className="text-[0.68rem] uppercase tracking-[0.14em] text-[#62584E] font-semibold">
                    Paper Studio Backend
                  </span>
                </div>
                <h1 className="font-editorial text-2xl sm:text-3xl text-[#211E1B] leading-tight truncate">
                  {title}
                </h1>
                {subtitle && <p className="text-xs text-[#62584E] mt-0.5">{subtitle}</p>}
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {openAlertsCount > 0 && activeSection !== "inventory" && (
                <button
                  type="button"
                  onClick={() => setLocation("/admin/inventory?filter=low_stock")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#A34F2A]/10 text-[#A34F2A] border border-[#A34F2A]/30 hover:bg-[#A34F2A]/15 transition-colors"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{openAlertsCount} low-stock SKUs</span>
                </button>
              )}
              {actions}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
