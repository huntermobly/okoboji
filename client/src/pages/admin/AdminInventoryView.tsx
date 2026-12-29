import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  History,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { Product } from "../../../../drizzle/schema";
import { ALL_PROCESSES, formatInr } from "../../../../shared/catalog";
import { ProductEditorDrawer } from "./ProductEditorDrawer";

type SubView = "catalog" | "alerts" | "ledger" | "csv";

export function AdminInventoryView() {
  const utils = trpc.useUtils();
  const initialFilter =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("filter") === "low_stock"
      ? "low_stock"
      : "all";

  const [subView, setSubView] = useState<SubView>("catalog");
  const [q, setQ] = useState("");
  const [processFilter, setProcessFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState<
    "all" | "in_stock" | "backorder" | "quote_only" | "unavailable" | "low_stock"
  >(initialFilter);
  const [publishedFilter, setPublishedFilter] = useState<"all" | "published" | "draft">("all");
  const [sort, setSort] = useState<
    "updated_desc" | "name_asc" | "stock_asc" | "price_desc" | "price_asc"
  >("name_asc");
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [editingProduct, setEditingProduct] = useState<Product | null | undefined>(undefined);
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjustMode, setAdjustMode] = useState<"delta" | "set">("delta");
  const [adjustQty, setAdjustQty] = useState("5");
  const [adjustStatus, setAdjustStatus] = useState<Product["stockStatus"]>("in_stock");
  const [adjustReason, setAdjustReason] = useState("");

  // CSV Import state
  const [csvText, setCsvText] = useState("");
  const [csvPreview, setCsvPreview] = useState<{
    totalRows: number;
    newCount: number;
    updateCount: number;
    sample: Array<{
      name: string;
      sku?: string | null;
      stockStatus?: string;
      stockQty?: number;
      priceInr?: number | null;
      mode: string;
    }>;
  } | null>(null);

  useEffect(() => {
    setPage(1);
    setSelectedIds([]);
  }, [q, processFilter, stockFilter, publishedFilter, sort]);

  const listQuery = trpc.admin.inventory.list.useQuery({
    q: q.trim() || undefined,
    process: processFilter === "all" ? undefined : processFilter,
    stockStatus: stockFilter,
    published: publishedFilter,
    sort,
    page,
    pageSize: 25,
  });

  const alertsQuery = trpc.admin.inventory.alerts.useQuery(
    { status: "all" },
    { enabled: subView === "alerts" }
  );
  const ledgerQuery = trpc.admin.inventory.ledger.useQuery(
    { limit: 100 },
    { enabled: subView === "ledger" }
  );

  const adjustMut = trpc.admin.inventory.adjustStock.useMutation();
  const bulkMut = trpc.admin.inventory.bulkAction.useMutation();
  const deleteMut = trpc.admin.inventory.delete.useMutation();
  const syncAlertsMut = trpc.admin.inventory.syncAlerts.useMutation();
  const updateAlertMut = trpc.admin.inventory.updateAlert.useMutation();
  const previewCsvMut = trpc.admin.inventory.previewCsv.useMutation();
  const importCsvMut = trpc.admin.inventory.importCsv.useMutation();

  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 25));

  const toggleSelect = (id: number) =>
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));

  const toggleSelectAll = () => {
    if (selectedIds.length === items.length && items.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map(i => i.id));
    }
  };

  const refreshAll = () => {
    utils.admin.inventory.list.invalidate();
    utils.admin.inventory.alerts.invalidate();
    utils.admin.inventory.ledger.invalidate();
    utils.admin.dashboard.invalidate();
  };

  const handleQuickAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    try {
      await adjustMut.mutateAsync({
        productId: adjustTarget.id,
        mode: adjustMode,
        quantity: Number(adjustQty) || 0,
        stockStatus: adjustStatus,
        changeType: adjustMode === "delta" && Number(adjustQty) > 0 ? "restock" : "adjustment",
        reason: adjustReason.trim() || "Manual inventory update from Admin Console",
      });
      toast.success(`Stock updated for ${adjustTarget.name}`);
      setAdjustTarget(null);
      setAdjustReason("");
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update stock");
    }
  };

  const handleBulk = async (
    action: "set_status" | "publish" | "unpublish" | "adjust_qty",
    opts?: { stockStatus?: Product["stockStatus"]; quantityDelta?: number }
  ) => {
    if (selectedIds.length === 0) return;
    try {
      const res = await bulkMut.mutateAsync({
        productIds: selectedIds,
        action,
        stockStatus: opts?.stockStatus,
        quantityDelta: opts?.quantityDelta,
        reason: `Bulk ${action} on ${selectedIds.length} SKUs`,
      });
      toast.success(`Updated ${res.updatedCount} machinery SKUs`);
      setSelectedIds([]);
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk operation failed");
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await utils.admin.inventory.exportCsv.fetch();
      const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${res.filename}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CSV export failed");
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ""));
      setCsvPreview(null);
    };
    reader.readAsText(file);
  };

  const handlePreviewCsv = async () => {
    if (!csvText.trim()) return;
    try {
      const res = await previewCsvMut.mutateAsync({ csvContent: csvText });
      setCsvPreview(res);
      toast.success(`Parsed ${res.totalRows} rows (${res.newCount} new, ${res.updateCount} updates)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CSV preview failed");
    }
  };

  const handleCommitCsv = async () => {
    if (!csvText.trim()) return;
    try {
      const res = await importCsvMut.mutateAsync({ csvContent: csvText });
      toast.success(`Imported ${res.total} SKUs (${res.created} created, ${res.updated} updated)`);
      setCsvPreview(null);
      setCsvText("");
      refreshAll();
      setSubView("catalog");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CSV import failed");
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation & Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8CABB] pb-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "catalog", label: `Catalog (${total})` },
              { id: "alerts", label: "Low-Stock Alerts" },
              { id: "ledger", label: "Stock Movement Ledger" },
              { id: "csv", label: "CSV Import / Export" },
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.08em] border transition-colors ${
                subView === tab.id
                  ? "bg-[#211E1B] text-[#F7F2E8] border-[#211E1B]"
                  : "bg-[#FFFCF6] text-[#62584E] border-[#D8CABB] hover:border-[#211E1B]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="studio-btn-outline min-h-[38px] px-3 text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setEditingProduct(null)}
            className="studio-btn-primary min-h-[38px] px-3.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Machine</span>
          </button>
        </div>
      </div>

      {/* SUBVIEW 1: CATALOG & INVENTORY TABLE */}
      {subView === "catalog" && (
        <div className="space-y-4">
          {/* Filter Toolbar */}
          <div className="bg-[#FFFCF6] border border-[#D8CABB] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-4 relative">
              <Search className="w-4 h-4 text-[#62584E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={q}
                onChange={e => setQ(e.target.value)}
                placeholder="Search machine name, SKU, model, slug…"
                className="w-full min-h-[40px] pl-9 pr-3 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
              />
            </div>
            <select
              value={processFilter}
              onChange={e => setProcessFilter(e.target.value)}
              className="lg:col-span-2 min-h-[40px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
            >
              <option value="all">All Processes</option>
              {ALL_PROCESSES.map(p => (
                <option key={p.slug} value={p.slug}>
                  {p.label}
                </option>
              ))}
            </select>
            <select
              value={stockFilter}
              onChange={e => setStockFilter(e.target.value as typeof stockFilter)}
              className="lg:col-span-2 min-h-[40px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
            >
              <option value="all">All Stock States</option>
              <option value="in_stock">In Stock</option>
              <option value="low_stock">Low Stock Watchlist</option>
              <option value="backorder">Backorder</option>
              <option value="quote_only">Quote Only</option>
              <option value="unavailable">Unavailable</option>
            </select>
            <select
              value={publishedFilter}
              onChange={e => setPublishedFilter(e.target.value as typeof publishedFilter)}
              className="lg:col-span-2 min-h-[40px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
            >
              <option value="all">Published & Draft</option>
              <option value="published">Published Only</option>
              <option value="draft">Drafts Only</option>
            </select>
            <select
              value={sort}
              onChange={e => setSort(e.target.value as typeof sort)}
              className="lg:col-span-2 min-h-[40px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
            >
              <option value="name_asc">Name A–Z</option>
              <option value="stock_asc">Lowest Stock First</option>
              <option value="price_desc">Price High → Low</option>
              <option value="price_asc">Price Low → High</option>
              <option value="updated_desc">Recently Updated</option>
            </select>
          </div>

          {/* Bulk Action Bar */}
          {selectedIds.length > 0 && (
            <div className="bg-[#211E1B] text-[#F7F2E8] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-semibold tabular-nums">
                {selectedIds.length} machine{selectedIds.length > 1 ? "s" : ""} selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={bulkMut.isPending}
                  onClick={() => handleBulk("adjust_qty", { quantityDelta: 5 })}
                  className="px-2.5 py-1.5 bg-[#A34F2A] text-white font-medium"
                >
                  +5 Stock
                </button>
                <button
                  type="button"
                  disabled={bulkMut.isPending}
                  onClick={() => handleBulk("set_status", { stockStatus: "in_stock" })}
                  className="px-2.5 py-1.5 border border-[#5B534B] hover:border-white"
                >
                  Mark In Stock
                </button>
                <button
                  type="button"
                  disabled={bulkMut.isPending}
                  onClick={() => handleBulk("set_status", { stockStatus: "backorder" })}
                  className="px-2.5 py-1.5 border border-[#5B534B] hover:border-white"
                >
                  Mark Backorder
                </button>
                <button
                  type="button"
                  disabled={bulkMut.isPending}
                  onClick={() => handleBulk("publish")}
                  className="px-2.5 py-1.5 border border-[#5B534B] hover:border-white"
                >
                  Publish
                </button>
                <button
                  type="button"
                  disabled={bulkMut.isPending}
                  onClick={() => handleBulk("unpublish")}
                  className="px-2.5 py-1.5 border border-[#5B534B] hover:border-white"
                >
                  Unpublish
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-2 py-1.5 text-[#B9AEA2] hover:text-white"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Inventory Table */}
          <div className="bg-[#FFFCF6] border border-[#D8CABB] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#D8CABB] bg-[#F7F2E8]/80 text-[0.68rem] uppercase tracking-[0.12em] text-[#62584E]">
                  <th className="p-3 w-8">
                    <input
                      type="checkbox"
                      checked={items.length > 0 && selectedIds.length === items.length}
                      onChange={toggleSelectAll}
                      className="accent-[#A34F2A]"
                      aria-label="Select all visible products"
                    />
                  </th>
                  <th className="p-3">Machine & SKU</th>
                  <th className="p-3">Process</th>
                  <th className="p-3">Price (INR)</th>
                  <th className="p-3">Stock & Status</th>
                  <th className="p-3">Metadata</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8CABB]/70">
                {listQuery.isLoading ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-[#62584E]">
                      Loading machinery catalog…
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-[#62584E]">
                      No machines match the current filters.
                    </td>
                  </tr>
                ) : (
                  items.map(p => {
                    const price = p.salePriceInr ?? p.regularPriceInr;
                    const isLow =
                      p.stockQty <= (p.lowStockThreshold ?? 3) && p.stockStatus !== "quote_only";
                    const offerCount = Array.isArray(p.offerBlocksJson)
                      ? p.offerBlocksJson.length
                      : 0;
                    const hasDims = Boolean(p.lengthCm && p.widthCm && p.heightCm);
                    return (
                      <tr key={p.id} className="hover:bg-[#F7F2E8]/40">
                        <td className="p-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(p.id)}
                            onChange={() => toggleSelect(p.id)}
                            className="accent-[#A34F2A]"
                          />
                        </td>
                        <td className="p-3 max-w-[300px]">
                          <p className="font-medium text-[#211E1B] truncate">{p.name}</p>
                          <p className="text-[0.7rem] text-[#62584E] truncate">
                            {p.sku || `No SKU`} · {p.published ? "Published" : "Draft"}
                            {p.warehouseLocation ? ` · ${p.warehouseLocation}` : ""}
                          </p>
                        </td>
                        <td className="p-3 capitalize text-[#62584E]">{p.primaryProcess}</td>
                        <td className="p-3 tabular-nums">
                          <p className="font-semibold text-[#211E1B]">{formatInr(price)}</p>
                          {p.costPriceInr != null && (
                            <p className="text-[0.68rem] text-[#62584E]">
                              Cost {formatInr(p.costPriceInr)}
                            </p>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase border ${
                                p.stockStatus === "in_stock"
                                  ? "bg-[#2F5E3F]/10 text-[#2F5E3F] border-[#2F5E3F]/30"
                                  : p.stockStatus === "backorder"
                                    ? "bg-[#A34F2A]/10 text-[#A34F2A] border-[#A34F2A]/30"
                                    : "bg-[#F7F2E8] text-[#62584E] border-[#D8CABB]"
                              }`}
                            >
                              {p.stockStatus.replace("_", " ")}
                            </span>
                            <span
                              className={`font-semibold tabular-nums ${
                                isLow ? "text-[#A34F2A]" : "text-[#211E1B]"
                              }`}
                            >
                              Qty {p.stockQty}
                            </span>
                          </div>
                        </td>
                        <td className="p-3 text-[0.68rem] text-[#62584E] space-x-1.5 whitespace-nowrap">
                          {offerCount > 0 && (
                            <span className="px-1.5 py-0.5 bg-[#F7F2E8] border border-[#D8CABB]">
                              {offerCount} offers
                            </span>
                          )}
                          {p.merchantJsonLd && (
                            <span className="px-1.5 py-0.5 bg-[#F7F2E8] border border-[#D8CABB]">
                              JSON-LD
                            </span>
                          )}
                          {hasDims && (
                            <span className="px-1.5 py-0.5 bg-[#F7F2E8] border border-[#D8CABB]">
                              {p.lengthCm}×{p.widthCm}×{p.heightCm}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustTarget(p);
                                setAdjustStatus(p.stockStatus);
                                setAdjustMode("delta");
                                setAdjustQty("5");
                              }}
                              title="Quick adjust stock"
                              className="p-1.5 border border-[#D8CABB] hover:border-[#211E1B] text-[#211E1B]"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingProduct(p)}
                              title="Edit product & metadata"
                              className="p-1.5 border border-[#D8CABB] hover:border-[#A34F2A] text-[#211E1B]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Delete "${p.name}"? This cannot be undone.`))
                                  return;
                                try {
                                  await deleteMut.mutateAsync({ id: p.id });
                                  toast.success(`Deleted ${p.name}`);
                                  refreshAll();
                                } catch (err) {
                                  toast.error(err instanceof Error ? err.message : "Delete failed");
                                }
                              }}
                              title="Delete machine"
                              className="p-1.5 border border-[#D8CABB] hover:border-[#9A2C22] text-[#9A2C22]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between text-xs text-[#62584E]">
            <span className="tabular-nums">
              Showing page {page} of {totalPages} ({total} total machines)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                className="px-3 py-1.5 border border-[#D8CABB] bg-[#FFFCF6] disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 border border-[#D8CABB] bg-[#FFFCF6] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW 2: LOW-STOCK ALERTS */}
      {subView === "alerts" && (
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-xl text-[#211E1B]">Automated Stock Alerts</h2>
              <p className="text-xs text-[#62584E]">
                Triggered automatically whenever a SKU drops to or below its threshold
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await syncAlertsMut.mutateAsync();
                toast.success(`Scanned ${res.scanned} SKUs · ${res.openAlerts} open alerts`);
                alertsQuery.refetch();
              }}
              className="studio-btn-outline min-h-[36px] px-3 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncAlertsMut.isPending ? "animate-spin" : ""}`} />
              <span>Rescan All 224 SKUs</span>
            </button>
          </div>
          {(alertsQuery.data?.length ?? 0) === 0 ? (
            <div className="py-10 text-center text-xs text-[#2F5E3F] flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>No stock alerts recorded. Click Rescan to check all thresholds.</span>
            </div>
          ) : (
            <div className="divide-y divide-[#D8CABB]/70 text-xs">
              {alertsQuery.data!.map(a => (
                <div key={a.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[#211E1B] flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#A34F2A]" />
                      <span>{a.productName}</span>
                    </p>
                    <p className="text-[#62584E] mt-0.5">
                      {a.sku || `SKU #${a.productId}`} · Qty {a.currentQty} (threshold{" "}
                      {a.thresholdQty}) ·{" "}
                      <span className="uppercase font-semibold">{a.alertType.replace("_", " ")}</span> ·{" "}
                      Status: <strong className="uppercase">{a.status}</strong>
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {a.status === "open" && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateAlertMut.mutateAsync({ id: a.id, status: "acknowledged" });
                          alertsQuery.refetch();
                        }}
                        className="px-2.5 py-1 border border-[#D8CABB] hover:border-[#211E1B]"
                      >
                        Acknowledge
                      </button>
                    )}
                    {a.status !== "resolved" && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateAlertMut.mutateAsync({ id: a.id, status: "resolved" });
                          alertsQuery.refetch();
                        }}
                        className="px-2.5 py-1 bg-[#2F5E3F] text-white"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 3: STOCK MOVEMENT LEDGER */}
      {subView === "ledger" && (
        <div className="bg-[#FFFCF6] border border-[#D8CABB] overflow-x-auto">
          <div className="px-5 py-4 border-b border-[#D8CABB] flex items-center gap-2">
            <History className="w-4 h-4 text-[#A34F2A]" />
            <h2 className="font-editorial text-xl text-[#211E1B]">Immutable Stock Movement Ledger</h2>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#D8CABB] bg-[#F7F2E8]/80 text-[0.68rem] uppercase tracking-[0.12em] text-[#62584E]">
                <th className="p-3">Timestamp</th>
                <th className="p-3">Machine / SKU</th>
                <th className="p-3">Event</th>
                <th className="p-3">Delta</th>
                <th className="p-3">Qty Change</th>
                <th className="p-3">Actor & Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8CABB]/70">
              {(ledgerQuery.data?.length ?? 0) === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-[#62584E]">
                    No inventory transactions logged yet. Stock adjustments, restocks, and order
                    deductions will appear here.
                  </td>
                </tr>
              ) : (
                ledgerQuery.data!.map(row => (
                  <tr key={row.id}>
                    <td className="p-3 tabular-nums text-[#62584E] whitespace-nowrap">
                      {new Date(row.createdAt).toLocaleString("en-IN")}
                    </td>
                    <td className="p-3 font-medium text-[#211E1B]">
                      {row.productName}
                      {row.sku && <span className="text-[#62584E] ml-1">({row.sku})</span>}
                    </td>
                    <td className="p-3 uppercase text-[0.68rem]">{row.changeType}</td>
                    <td
                      className={`p-3 font-semibold tabular-nums ${
                        row.quantityDelta > 0
                          ? "text-[#2F5E3F]"
                          : row.quantityDelta < 0
                            ? "text-[#9A2C22]"
                            : "text-[#62584E]"
                      }`}
                    >
                      {row.quantityDelta > 0 ? `+${row.quantityDelta}` : row.quantityDelta}
                    </td>
                    <td className="p-3 tabular-nums">
                      {row.previousQty} → {row.newQty}
                    </td>
                    <td className="p-3 text-[#62584E]">
                      <strong className="text-[#211E1B]">{row.actorName || "System"}</strong>
                      {row.reason ? ` — ${row.reason}` : ""}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* SUBVIEW 4: CSV IMPORT & EXPORT */}
      {subView === "csv" && (
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-editorial text-2xl text-[#211E1B]">
                WooCommerce Machinery CSV Import & Export
              </h2>
              <p className="text-xs text-[#62584E] mt-1">
                Supports all 84 WooCommerce export columns including Offer Blocks, Live Demo CTA,
                WhatsApp templates, physical dimensions (L×W×H cm), and Merchant JSON-LD.
              </p>
            </div>
            <button type="button" onClick={handleExportCsv} className="studio-btn-outline text-xs">
              <Download className="w-4 h-4" />
              <span>Download Full Catalog CSV</span>
            </button>
          </div>

          <div className="p-4 bg-[#F7F2E8] border border-[#D8CABB] space-y-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#211E1B] cursor-pointer">
              <Upload className="w-4 h-4 text-[#A34F2A]" />
              <span>Upload WooCommerce Product Export (.csv)</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileUpload}
                className="ml-2 text-xs"
              />
            </label>
            <textarea
              rows={6}
              value={csvText}
              onChange={e => {
                setCsvText(e.target.value);
                setCsvPreview(null);
              }}
              placeholder="Or paste WooCommerce CSV content here…"
              className="w-full p-3 bg-[#FFFCF6] border border-[#D8CABB] font-mono text-xs"
            />
            <div className="flex gap-3">
              <button
                type="button"
                disabled={!csvText.trim() || previewCsvMut.isPending}
                onClick={handlePreviewCsv}
                className="studio-btn-outline text-xs"
              >
                {previewCsvMut.isPending ? "Parsing…" : "1. Preview Import"}
              </button>
              {csvPreview && (
                <button
                  type="button"
                  disabled={importCsvMut.isPending}
                  onClick={handleCommitCsv}
                  className="studio-btn-primary text-xs"
                >
                  {importCsvMut.isPending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Importing…</span>
                    </>
                  ) : (
                    <span>
                      2. Commit {csvPreview.totalRows} Rows ({csvPreview.newCount} new ·{" "}
                      {csvPreview.updateCount} updates)
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>

          {csvPreview && (
            <div className="border border-[#D8CABB] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F2E8] border-b border-[#D8CABB]">
                  <tr>
                    <th className="p-2.5">Action</th>
                    <th className="p-2.5">Machine</th>
                    <th className="p-2.5">SKU</th>
                    <th className="p-2.5">Stock</th>
                    <th className="p-2.5">Regular Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8CABB]/60">
                  {csvPreview.sample.map((row, idx) => (
                    <tr key={idx}>
                      <td className="p-2.5 uppercase font-semibold text-[#A34F2A]">{row.mode}</td>
                      <td className="p-2.5">{row.name}</td>
                      <td className="p-2.5 text-[#62584E]">{row.sku || "—"}</td>
                      <td className="p-2.5">
                        {row.stockStatus} ({row.stockQty})
                      </td>
                      <td className="p-2.5 tabular-nums">{formatInr(row.priceInr ?? null)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Quick Stock Adjust Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#211E1B]/50" onClick={() => setAdjustTarget(null)} />
          <form
            onSubmit={handleQuickAdjustSubmit}
            className="relative z-10 bg-[#FFFCF6] border border-[#D8CABB] p-6 max-w-md w-full space-y-4"
          >
            <div>
              <p className="text-[0.68rem] uppercase tracking-[0.12em] text-[#A34F2A] font-semibold">
                Atomic Stock Adjustment
              </p>
              <h3 className="font-editorial text-2xl text-[#211E1B] mt-0.5">{adjustTarget.name}</h3>
              <p className="text-xs text-[#62584E]">
                Current quantity: <strong className="tabular-nums">{adjustTarget.stockQty}</strong>{" "}
                · Status: {adjustTarget.stockStatus}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#62584E] mb-1">Adjustment Mode</label>
                <select
                  value={adjustMode}
                  onChange={e => setAdjustMode(e.target.value as "delta" | "set")}
                  className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                >
                  <option value="delta">Add / Subtract (±)</option>
                  <option value="set">Set Exact Quantity</option>
                </select>
              </div>
              <div>
                <label className="block text-[#62584E] mb-1">Quantity</label>
                <input
                  type="number"
                  value={adjustQty}
                  onChange={e => setAdjustQty(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block text-[#62584E] mb-1">Stock Status</label>
              <select
                value={adjustStatus}
                onChange={e => setAdjustStatus(e.target.value as Product["stockStatus"])}
                className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
              >
                <option value="in_stock">In Stock</option>
                <option value="backorder">Backorder</option>
                <option value="quote_only">Quote Only</option>
                <option value="unavailable">Unavailable</option>
              </select>
            </div>

            <div className="text-xs">
              <label className="block text-[#62584E] mb-1">Audit Reason</label>
              <input
                value={adjustReason}
                onChange={e => setAdjustReason(e.target.value)}
                placeholder="e.g. Container shipment received at Delhi warehouse"
                className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="studio-btn-outline text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adjustMut.isPending}
                className="studio-btn-primary text-xs"
              >
                {adjustMut.isPending ? "Saving…" : "Apply Stock Change"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full Product & Metadata Editor Drawer */}
      {editingProduct !== undefined && (
        <ProductEditorDrawer
          product={editingProduct}
          onClose={() => setEditingProduct(undefined)}
          onSaved={refreshAll}
        />
      )}
    </div>
  );
}
