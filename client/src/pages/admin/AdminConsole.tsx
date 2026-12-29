import React from "react";
import { useParams } from "wouter";
import { AdminShell, type AdminSectionKey } from "./AdminShell";
import { AdminDashboardView } from "./AdminDashboardView";
import { AdminInventoryView } from "./AdminInventoryView";
import { AdminOrdersView, AdminQuotesView } from "./AdminOrdersQuotesView";
import {
  AdminAuditView,
  AdminCouponsView,
  AdminCustomersView,
  AdminSeoView,
} from "./AdminGrowthViews";
import { AdminSettingsView } from "./AdminSettingsView";

const SECTION_META: Record<AdminSectionKey, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Operations Dashboard",
    subtitle: "Executive summaries across revenue, 224 machinery SKUs, B2B quotes, and SEO health",
  },
  inventory: {
    title: "Inventory & Machinery Catalog",
    subtitle: "Manage stock levels, enriched WooCommerce CSV metadata, alerts, ledger, and bulk CSV sync",
  },
  orders: {
    title: "Order Management (OMS)",
    subtitle: "Track storefront orders, freight dispatch, LR tracking numbers, and fulfillment timelines",
  },
  quotes: {
    title: "B2B Quotes & Sourcing Pipeline",
    subtitle: "Issue formal INR quotes, manage custom sourcing requests, and convert approved quotes to orders",
  },
  coupons: {
    title: "Coupons & Promotions",
    subtitle: "Create percentage or fixed-INR discount codes validated live at storefront checkout",
  },
  customers: {
    title: "Customers & Buyer CRM",
    subtitle: "Inspect registered workshops, lifetime spend, quote history, and admin role permissions",
  },
  seo: {
    title: "On-Site SEO & AI Snippet Center",
    subtitle: "Audit per-product GEO/SEO scores, edit Merchant JSON-LD, and ping IndexNow",
  },
  audit: {
    title: "Admin Audit Trail",
    subtitle: "Immutable log of catalog edits, stock movements, order changes, and settings updates",
  },
  settings: {
    title: "Dynamic Store Settings",
    subtitle: "Configure branding, WhatsApp/showroom links, GST/shipping, inventory rules, SEO, and feature flags",
  },
};

export default function AdminConsole() {
  const params = useParams<{ section?: string }>();
  const raw = (params.section || "dashboard").toLowerCase();
  const validKeys = Object.keys(SECTION_META) as AdminSectionKey[];
  const activeSection: AdminSectionKey = validKeys.includes(raw as AdminSectionKey)
    ? (raw as AdminSectionKey)
    : "dashboard";

  const meta = SECTION_META[activeSection];

  return (
    <AdminShell activeSection={activeSection} title={meta.title} subtitle={meta.subtitle}>
      {activeSection === "dashboard" && <AdminDashboardView />}
      {activeSection === "inventory" && <AdminInventoryView />}
      {activeSection === "orders" && <AdminOrdersView />}
      {activeSection === "quotes" && <AdminQuotesView />}
      {activeSection === "coupons" && <AdminCouponsView />}
      {activeSection === "customers" && <AdminCustomersView />}
      {activeSection === "seo" && <AdminSeoView />}
      {activeSection === "audit" && <AdminAuditView />}
      {activeSection === "settings" && <AdminSettingsView />}
    </AdminShell>
  );
}
