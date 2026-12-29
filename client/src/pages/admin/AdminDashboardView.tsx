import React from "react";
import { useLocation } from "wouter";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  FileSpreadsheet,
  Globe,
  IndianRupee,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { formatInr } from "../../../../shared/catalog";

const BAR_COLORS = ["#A34F2A", "#211E1B", "#62584E", "#8C5A1E", "#2F5E3F", "#7E6B5A"];

export function AdminDashboardView() {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const query = trpc.admin.dashboard.useQuery();
  const quickRestockMut = trpc.admin.inventory.adjustStock.useMutation();
  const syncAlertsMut = trpc.admin.inventory.syncAlerts.useMutation();

  const handleQuickRestock = async (productId: number, name: string) => {
    try {
      await quickRestockMut.mutateAsync({
        productId,
        mode: "delta",
        quantity: 5,
        stockStatus: "in_stock",
        changeType: "restock",
        reason: "Quick +5 restock from Executive Dashboard",
      });
      toast.success(`Restocked +5 units for ${name}`);
      utils.admin.dashboard.invalidate();
      utils.admin.inventory.list.invalidate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Restock failed");
    }
  };

  const handleSyncAlerts = async () => {
    try {
      const res = await syncAlertsMut.mutateAsync();
      toast.success(`Scanned ${res.scanned} SKUs · ${res.openAlerts} active alerts synced`);
      utils.admin.dashboard.invalidate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Alert sync failed");
    }
  };

  if (query.isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 bg-[#FFFCF6] border border-[#D8CABB] animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 bg-[#FFFCF6] border border-[#D8CABB] animate-pulse" />
          <div className="h-80 bg-[#FFFCF6] border border-[#D8CABB] animate-pulse" />
        </div>
      </div>
    );
  }

  if (query.error || !query.data) {
    return (
      <div className="bg-[#FFFCF6] border border-[#D8CABB] p-8 text-center space-y-3">
        <p className="text-sm text-[#9A2C22]">
          {query.error?.message || "Could not load dashboard metrics."}
        </p>
        <button type="button" onClick={() => query.refetch()} className="studio-btn-primary">
          Retry
        </button>
      </div>
    );
  }

  const {
    kpis,
    seoHealth,
    processBreakdown,
    stockHealth,
    activityTimeline,
    lowStockPreview,
    recentOrders,
    recentQuotes,
    recentAudit,
    searchAnalytics,
  } = query.data;

  const kpiCards = [
    {
      label: "Confirmed Revenue (GMV)",
      value: formatInr(kpis.confirmedRevenueInr),
      sub: `${kpis.confirmedOrders} confirmed · AOV ${formatInr(kpis.avgOrderValueInr)}`,
      icon: IndianRupee,
      href: "/admin/orders",
      accent: false,
    },
    {
      label: "Orders & Fulfillment",
      value: String(kpis.totalOrders),
      sub: `${kpis.unfulfilledOrders} awaiting dispatch · ${kpis.pendingOrders} pending payment`,
      icon: ShoppingCart,
      href: "/admin/orders",
      accent: kpis.unfulfilledOrders > 0,
    },
    {
      label: "B2B Quote Pipeline",
      value: `${kpis.openQuotes} Open`,
      sub: `${kpis.totalQuotes} total · ${formatInr(kpis.quotedPipelineInr)} quoted`,
      icon: FileSpreadsheet,
      href: "/admin/quotes",
      accent: kpis.openQuotes > 0,
    },
    {
      label: "Catalog Inventory Value",
      value: formatInr(kpis.catalogValuationInr),
      sub: `${kpis.totalStockUnits} total units across ${kpis.totalProducts} SKUs`,
      icon: Boxes,
      href: "/admin/inventory",
      accent: false,
    },
    {
      label: "In-Stock Readiness",
      value: `${kpis.inStockCount} / ${kpis.totalProducts}`,
      sub: `${kpis.backorderCount} backorder · ${kpis.outOfStockCount} out · ${kpis.quoteOnlyCount} quote-only`,
      icon: TrendingUp,
      href: "/admin/inventory",
      accent: false,
    },
    {
      label: "Low-Stock Watchlist",
      value: String(kpis.lowStockCount),
      sub: `${kpis.publishedProducts} published · ${kpis.draftProducts} draft`,
      icon: AlertTriangle,
      href: "/admin/inventory?filter=low_stock",
      accent: kpis.lowStockCount > 0,
    },
    {
      label: "SEO & AI Snippet Score",
      value: `${seoHealth.avgScore}/100`,
      sub: `${seoHealth.withMerchantJsonLd} Merchant JSON-LD · ${seoHealth.withOfferBlocks} offer blocks`,
      icon: Globe,
      href: "/admin/seo",
      accent: false,
    },
    {
      label: "Buyers & Promotions",
      value: `${kpis.totalCustomers} Users`,
      sub: `${kpis.activeCoupons} active coupons${kpis.avgMarginPct != null ? ` · ${kpis.avgMarginPct}% avg margin` : ""}`,
      icon: Users,
      href: "/admin/customers",
      accent: false,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive KPI Grid */}
      <section aria-label="Executive KPIs" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map(card => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => setLocation(card.href)}
              className="text-left bg-[#FFFCF6] border border-[#D8CABB] hover:border-[#A34F2A] p-4 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[0.7rem] uppercase tracking-[0.12em] text-[#62584E] font-semibold">
                  {card.label}
                </span>
                <Icon
                  className={`w-4 h-4 ${
                    card.accent ? "text-[#A34F2A]" : "text-[#62584E] group-hover:text-[#A34F2A]"
                  }`}
                />
              </div>
              <p className="font-editorial text-2xl sm:text-[1.7rem] text-[#211E1B] mt-2 tabular-nums leading-tight">
                {card.value}
              </p>
              <p className="text-xs text-[#62584E] mt-1.5 truncate">{card.sub}</p>
            </button>
          );
        })}
      </section>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Process Catalog Distribution Bar Chart */}
        <div className="lg:col-span-7 bg-[#FFFCF6] border border-[#D8CABB] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-xl text-[#211E1B]">Machinery Catalog by Process</h2>
              <p className="text-xs text-[#62584E]">
                SKU count and stock distribution across all 10 finishing processes
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLocation("/admin/inventory")}
              className="text-xs font-medium text-[#A34F2A] hover:underline inline-flex items-center gap-1"
            >
              <span>Manage catalog</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={processBreakdown}
                margin={{ top: 8, right: 12, left: -12, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E8DEC9" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#62584E", fontSize: 11 }}
                  angle={-25}
                  textAnchor="end"
                  height={50}
                />
                <YAxis tick={{ fill: "#62584E", fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFCF6",
                    borderColor: "#D8CABB",
                    fontSize: "12px",
                  }}
                  formatter={(value: number, name: string) => [
                    name === "valuationInr" ? formatInr(value) : value,
                    name === "count" ? "Total SKUs" : name === "inStockCount" ? "In Stock" : name,
                  ]}
                />
                <Bar dataKey="count" name="count" radius={[2, 2, 0, 0]}>
                  {processBreakdown.map((_, idx) => (
                    <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 14-Day Orders & Quotes Activity Timeline */}
        <div className="lg:col-span-5 bg-[#FFFCF6] border border-[#D8CABB] p-5 space-y-4">
          <div>
            <h2 className="font-editorial text-xl text-[#211E1B]">14-Day Commerce Activity</h2>
            <p className="text-xs text-[#62584E]">Daily storefront orders & B2B quote requests</p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activityTimeline} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8DEC9" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#62584E", fontSize: 10 }} interval={2} />
                <YAxis tick={{ fill: "#62584E", fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFCF6",
                    borderColor: "#D8CABB",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="orders"
                  name="Orders"
                  stroke="#A34F2A"
                  fill="#A34F2A"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="quotes"
                  name="B2B Quotes"
                  stroke="#211E1B"
                  fill="#211E1B"
                  fillOpacity={0.1}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Stock Health + SEO & Metadata Completeness Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Stock Health Summary */}
        <div className="lg:col-span-5 bg-[#FFFCF6] border border-[#D8CABB] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-xl text-[#211E1B]">Inventory Stock Health</h2>
              <p className="text-xs text-[#62584E]">Live breakdown of all 224 machinery SKUs</p>
            </div>
            <button
              type="button"
              onClick={handleSyncAlerts}
              disabled={syncAlertsMut.isPending}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[#D8CABB] hover:border-[#211E1B]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncAlertsMut.isPending ? "animate-spin" : ""}`} />
              <span>Sync Alerts</span>
            </button>
          </div>
          <div className="space-y-3">
            {stockHealth.map(item => {
              const pct =
                kpis.totalProducts > 0 ? Math.round((item.count / kpis.totalProducts) * 100) : 0;
              const barColor =
                item.key === "in_stock"
                  ? "bg-[#2F5E3F]"
                  : item.key === "low_stock" || item.key === "backorder"
                    ? "bg-[#A34F2A]"
                    : "bg-[#62584E]";
              return (
                <div key={item.key} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[#211E1B]">{item.label}</span>
                    <span className="text-[#62584E] tabular-nums">
                      {item.count} SKUs ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 bg-[#EFE7D8] overflow-hidden">
                    <div className={`h-full ${barColor}`} style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Enriched CSV Metadata & SEO Coverage */}
        <div className="lg:col-span-7 bg-[#FFFCF6] border border-[#D8CABB] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-xl text-[#211E1B]">
                Product Metadata & On-Site SEO Coverage
              </h2>
              <p className="text-xs text-[#62584E]">
                Enriched WooCommerce metadata & AI Search (GEO) structured snippet readiness
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLocation("/admin/seo")}
              className="text-xs font-medium text-[#A34F2A] hover:underline inline-flex items-center gap-1"
            >
              <span>SEO Center</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: "Offer Blocks (Demo/Finance)", count: seoHealth.withOfferBlocks },
              { label: "Custom Merchant JSON-LD", count: seoHealth.withMerchantJsonLd },
              { label: "Custom SEO Titles", count: seoHealth.withCustomSeoTitle },
              { label: "Custom SEO Descriptions", count: seoHealth.withCustomSeoDesc },
              { label: "Structured Product FAQs", count: seoHealth.withFaqs },
              { label: "Average Snippet Score", count: seoHealth.avgScore, isPct: true },
            ].map(m => (
              <div key={m.label} className="p-3 bg-[#F7F2E8]/70 border border-[#D8CABB]">
                <p className="text-[0.7rem] text-[#62584E] uppercase tracking-[0.08em]">{m.label}</p>
                <p className="font-editorial text-2xl text-[#211E1B] mt-1 tabular-nums">
                  {m.isPct ? `${m.count}%` : `${m.count}/${seoHealth.totalProducts}`}
                </p>
              </div>
            ))}
          </div>

          {/* Site Search Insights Preview */}
          <div className="pt-3 border-t border-[#D8CABB] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#62584E]">
              <Search className="w-3.5 h-3.5 text-[#A34F2A]" />
              <span>
                Site searches logged:{" "}
                <strong className="text-[#211E1B] tabular-nums">
                  {searchAnalytics.totalSearches}
                </strong>{" "}
                · Zero-result queries:{" "}
                <strong className="text-[#211E1B] tabular-nums">
                  {searchAnalytics.zeroResultSearches.length}
                </strong>
              </span>
            </span>
            <a
              href="/feeds/google-merchant.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#A34F2A] hover:underline"
            >
              Inspect Google Merchant Feed →
            </a>
          </div>
        </div>
      </div>

      {/* Actionable Queues: Low-Stock Watchlist + Recent Orders & Quotes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Low-Stock / Backorder Action Queue */}
        <div className="lg:col-span-6 bg-[#FFFCF6] border border-[#D8CABB] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-xl text-[#211E1B]">Low-Stock & Backorder Queue</h2>
              <p className="text-xs text-[#62584E]">
                SKUs at or below threshold needing restock attention
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLocation("/admin/inventory?filter=low_stock")}
              className="text-xs text-[#A34F2A] hover:underline"
            >
              View all →
            </button>
          </div>
          {lowStockPreview.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#2F5E3F] flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>All published machines are comfortably stocked.</span>
            </div>
          ) : (
            <div className="divide-y divide-[#D8CABB]/70">
              {lowStockPreview.map(item => (
                <div
                  key={item.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#211E1B] truncate">{item.name}</p>
                    <p className="text-[#62584E]">
                      {item.sku || `ID #${item.id}`} ·{" "}
                      <span className="uppercase">{item.stockStatus.replace("_", " ")}</span> · Qty{" "}
                      <strong className="text-[#A34F2A] tabular-nums">{item.stockQty}</strong>{" "}
                      (min {item.lowStockThreshold})
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={quickRestockMut.isPending}
                    onClick={() => handleQuickRestock(item.id, item.name)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D8CABB] bg-[#F7F2E8] hover:border-[#211E1B] text-[#211E1B] font-medium"
                  >
                    <Plus className="w-3 h-3" />
                    <span>+5 Stock</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Orders + Recent Quotes + Audit */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-[#FFFCF6] border border-[#D8CABB] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl text-[#211E1B]">Recent Orders & B2B Quotes</h2>
              <button
                type="button"
                onClick={() => setLocation("/admin/orders")}
                className="text-xs text-[#A34F2A] hover:underline"
              >
                Open OMS →
              </button>
            </div>
            {recentOrders.length === 0 && recentQuotes.length === 0 ? (
              <p className="text-xs text-[#62584E] py-4">
                No storefront orders or B2B quote requests yet. Submissions from Checkout and Quote
                pages appear here immediately.
              </p>
            ) : (
              <div className="divide-y divide-[#D8CABB]/70 text-xs">
                {recentOrders.slice(0, 3).map(o => (
                  <div key={`o-${o.id}`} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold text-[#211E1B] tabular-nums">
                        {o.orderNumber}
                      </span>{" "}
                      <span className="text-[#62584E]">· {o.customerName}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-semibold tabular-nums">{formatInr(o.totalInr)}</span>
                      <span className="px-1.5 py-0.5 bg-[#F7F2E8] border border-[#D8CABB] uppercase text-[0.65rem]">
                        {o.orderStatus}
                      </span>
                    </div>
                  </div>
                ))}
                {recentQuotes.slice(0, 3).map(q => (
                  <div key={`q-${q.id}`} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold text-[#A34F2A] tabular-nums">
                        {q.referenceNumber}
                      </span>{" "}
                      <span className="text-[#62584E]">
                        · {q.customerName} ({q.requestType})
                      </span>
                    </div>
                    <span className="px-1.5 py-0.5 bg-[#F7F2E8] border border-[#D8CABB] uppercase text-[0.65rem] shrink-0">
                      {q.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#FFFCF6] border border-[#D8CABB] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl text-[#211E1B]">Recent Admin Activity</h2>
              <button
                type="button"
                onClick={() => setLocation("/admin/audit")}
                className="text-xs text-[#A34F2A] hover:underline"
              >
                Full audit trail →
              </button>
            </div>
            {recentAudit.length === 0 ? (
              <p className="text-xs text-[#62584E] py-2">
                Administrative changes to inventory, orders, quotes, coupons, and settings are logged
                automatically.
              </p>
            ) : (
              <ul className="divide-y divide-[#D8CABB]/70 text-xs">
                {recentAudit.slice(0, 5).map(log => (
                  <li key={log.id} className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#211E1B] truncate">{log.summary}</span>
                    <span className="text-[#62584E] shrink-0 tabular-nums">
                      {new Date(log.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
