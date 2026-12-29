import React, { useState } from "react";
import {
  Edit3,
  ExternalLink,
  Plus,
  Search,
  Send,
  Shield,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { formatInr } from "../../../../shared/catalog";

/* =========================== COUPONS =========================== */
export function AdminCouponsView() {
  const utils = trpc.useUtils();
  const listQuery = trpc.admin.coupons.list.useQuery();
  const createMut = trpc.admin.coupons.create.useMutation();
  const updateMut = trpc.admin.coupons.update.useMutation();
  const deleteMut = trpc.admin.coupons.delete.useMutation();

  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<"percentage" | "fixed_inr">("percentage");
  const [discountValue, setDiscountValue] = useState("10");
  const [minOrderInr, setMinOrderInr] = useState("0");
  const [maxDiscountInr, setMaxDiscountInr] = useState("");
  const [maxUses, setMaxUses] = useState("");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createMut.mutateAsync({
        code: code.trim().toUpperCase(),
        description: description.trim() || null,
        discountType,
        discountValue: Number(discountValue) || 1,
        minOrderInr: Number(minOrderInr) || 0,
        maxDiscountInr: maxDiscountInr.trim() ? Number(maxDiscountInr) : null,
        maxUses: maxUses.trim() ? Number(maxUses) : null,
        active: true,
      });
      toast.success(`Created coupon ${code.trim().toUpperCase()}`);
      setCode("");
      setDescription("");
      utils.admin.coupons.list.invalidate();
      utils.admin.dashboard.invalidate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create coupon");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleCreate}
        className="lg:col-span-4 bg-[#FFFCF6] border border-[#D8CABB] p-5 space-y-3.5 text-xs self-start"
      >
        <h2 className="font-editorial text-2xl text-[#211E1B]">New Promo / B2B Coupon</h2>
        <div>
          <label className="block text-[#62584E] mb-1">Coupon Code *</label>
          <input
            required
            value={code}
            onChange={e => setCode(e.target.value.toUpperCase())}
            placeholder="e.g. STUDIO10 or BULK5000"
            className="w-full min-h-[38px] px-3 bg-[#F7F2E8] border border-[#D8CABB] uppercase tracking-wider font-semibold"
          />
        </div>
        <div>
          <label className="block text-[#62584E] mb-1">Description</label>
          <input
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="Trade show or repeat workshop discount"
            className="w-full min-h-[38px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[#62584E] mb-1">Discount Type</label>
            <select
              value={discountType}
              onChange={e => setDiscountType(e.target.value as typeof discountType)}
              className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed_inr">Fixed Amount (₹)</option>
            </select>
          </div>
          <div>
            <label className="block text-[#62584E] mb-1">
              Value ({discountType === "percentage" ? "%" : "₹"})
            </label>
            <input
              type="number"
              min={1}
              required
              value={discountValue}
              onChange={e => setDiscountValue(e.target.value)}
              className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-[#62584E] mb-1">Min Order ₹</label>
            <input
              type="number"
              min={0}
              value={minOrderInr}
              onChange={e => setMinOrderInr(e.target.value)}
              className="w-full min-h-[38px] px-2 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[#62584E] mb-1">Max Cap ₹</label>
            <input
              type="number"
              min={1}
              value={maxDiscountInr}
              onChange={e => setMaxDiscountInr(e.target.value)}
              placeholder="Optional"
              className="w-full min-h-[38px] px-2 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[#62584E] mb-1">Max Uses</label>
            <input
              type="number"
              min={1}
              value={maxUses}
              onChange={e => setMaxUses(e.target.value)}
              placeholder="∞"
              className="w-full min-h-[38px] px-2 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
            />
          </div>
        </div>
        <button type="submit" disabled={createMut.isPending} className="studio-btn-primary w-full">
          <Plus className="w-4 h-4" />
          <span>{createMut.isPending ? "Creating…" : "Create Coupon"}</span>
        </button>
      </form>

      <div className="lg:col-span-8 bg-[#FFFCF6] border border-[#D8CABB] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#D8CABB] bg-[#F7F2E8] text-[0.68rem] uppercase tracking-[0.12em] text-[#62584E]">
              <th className="p-3">Code</th>
              <th className="p-3">Discount</th>
              <th className="p-3">Min Order</th>
              <th className="p-3">Redemptions</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D8CABB]/70">
            {(listQuery.data?.length ?? 0) === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-[#62584E]">
                  No promotional coupons created yet.
                </td>
              </tr>
            ) : (
              listQuery.data!.map(c => (
                <tr key={c.id}>
                  <td className="p-3">
                    <span className="font-semibold tracking-wider text-[#211E1B]">{c.code}</span>
                    {c.description && <p className="text-[0.68rem] text-[#62584E]">{c.description}</p>}
                  </td>
                  <td className="p-3 font-semibold tabular-nums">
                    {c.discountType === "percentage"
                      ? `${c.discountValue}% off`
                      : `${formatInr(c.discountValue)} off`}
                  </td>
                  <td className="p-3 tabular-nums text-[#62584E]">{formatInr(c.minOrderInr)}</td>
                  <td className="p-3 tabular-nums">
                    {c.usedCount} / {c.maxUses ?? "∞"}
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={async () => {
                        await updateMut.mutateAsync({ id: c.id, active: !c.active });
                        utils.admin.coupons.list.invalidate();
                      }}
                      className={`px-2 py-0.5 text-[0.68rem] uppercase font-semibold border ${
                        c.active
                          ? "bg-[#2F5E3F]/10 text-[#2F5E3F] border-[#2F5E3F]/30"
                          : "bg-[#F7F2E8] text-[#62584E] border-[#D8CABB]"
                      }`}
                    >
                      {c.active ? "Active" : "Paused"}
                    </button>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteMut.mutateAsync({ id: c.id });
                        toast.success(`Deleted ${c.code}`);
                        utils.admin.coupons.list.invalidate();
                      }}
                      className="p-1.5 text-[#9A2C22] hover:bg-[#9A2C22]/10"
                      aria-label={`Delete ${c.code}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================== CUSTOMERS CRM =========================== */
export function AdminCustomersView() {
  const utils = trpc.useUtils();
  const [q, setQ] = useState("");
  const query = trpc.admin.customers.list.useQuery({ q: q.trim() || undefined });
  const roleMut = trpc.admin.customers.setRole.useMutation();

  return (
    <div className="space-y-4">
      <div className="bg-[#FFFCF6] border border-[#D8CABB] p-4 max-w-md relative">
        <Search className="w-4 h-4 text-[#62584E] absolute left-7 top-1/2 -translate-y-1/2" />
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Search buyer name or email…"
          className="w-full min-h-[38px] pl-9 pr-3 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
        />
      </div>

      <div className="bg-[#FFFCF6] border border-[#D8CABB] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#D8CABB] bg-[#F7F2E8] text-[0.68rem] uppercase tracking-[0.12em] text-[#62584E]">
              <th className="p-3">Customer</th>
              <th className="p-3">Role</th>
              <th className="p-3">Orders</th>
              <th className="p-3">Total Spend (INR)</th>
              <th className="p-3">B2B Quotes</th>
              <th className="p-3">Last Sign-in</th>
              <th className="p-3 text-right">Access</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D8CABB]/70">
            {(query.data?.length ?? 0) === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-[#62584E]">
                  No registered buyers found.
                </td>
              </tr>
            ) : (
              query.data!.map(c => (
                <tr key={c.id}>
                  <td className="p-3">
                    <p className="font-medium text-[#211E1B]">{c.name || "Unnamed Buyer"}</p>
                    <p className="text-[0.68rem] text-[#62584E]">
                      {c.email || c.loginMethod || `User #${c.id}`}
                    </p>
                  </td>
                  <td className="p-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[0.68rem] uppercase font-semibold border ${
                        c.role === "admin"
                          ? "bg-[#A34F2A]/10 text-[#A34F2A] border-[#A34F2A]/30"
                          : "bg-[#F7F2E8] text-[#62584E] border-[#D8CABB]"
                      }`}
                    >
                      <Shield className="w-3 h-3" />
                      {c.role}
                    </span>
                  </td>
                  <td className="p-3 tabular-nums">{c.orderCount}</td>
                  <td className="p-3 font-semibold tabular-nums">{formatInr(c.totalSpendInr)}</td>
                  <td className="p-3 tabular-nums">{c.quoteCount}</td>
                  <td className="p-3 tabular-nums text-[#62584E]">
                    {new Date(c.lastSignedIn).toLocaleDateString("en-IN")}
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      disabled={roleMut.isPending}
                      onClick={async () => {
                        const nextRole = c.role === "admin" ? "user" : "admin";
                        await roleMut.mutateAsync({ userId: c.id, role: nextRole });
                        toast.success(`Updated ${c.name || "user"} to ${nextRole}`);
                        utils.admin.customers.list.invalidate();
                      }}
                      className="px-2.5 py-1 border border-[#D8CABB] hover:border-[#211E1B] text-[0.7rem]"
                    >
                      Make {c.role === "admin" ? "Buyer" : "Admin"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================== SEO & AI SNIPPETS CENTER =========================== */
export function AdminSeoView() {
  const utils = trpc.useUtils();
  const [q, setQ] = useState("");
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [page, setPage] = useState(1);

  const auditQuery = trpc.admin.seo.audit.useQuery({
    q: q.trim() || undefined,
    onlyIssues,
    page,
    pageSize: 25,
  });
  const quickSaveMut = trpc.admin.seo.quickUpdate.useMutation();
  const pingMut = trpc.admin.seo.pingAllCoreUrls.useMutation();

  const [editing, setEditing] = useState<{
    id: number;
    name: string;
    seoTitle: string;
    seoDescription: string;
    merchantJsonLd: string;
  } | null>(null);

  const items = auditQuery.data?.items ?? [];
  const totalCount = auditQuery.data?.total ?? 0;
  const avgScore = auditQuery.data?.avgScore;

  return (
    <div className="space-y-5">
      {/* Live Crawlable Assets Bar */}
      <div className="bg-[#FFFCF6] border border-[#D8CABB] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-editorial text-2xl text-[#211E1B]">
            On-Site SEO, AI Search (GEO) & Snippet Health
          </h2>
          <p className="text-xs text-[#62584E]">
            Average catalog snippet score:{" "}
            <strong className="text-[#211E1B] tabular-nums">{avgScore ?? "—"}/100</strong> ·{" "}
            <strong className="text-[#211E1B] tabular-nums">{totalCount}</strong> machines matching
            filter
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[
            { label: "sitemap.xml", href: "/sitemap.xml" },
            { label: "robots.txt", href: "/robots.txt" },
            { label: "llms.txt", href: "/llms.txt" },
            { label: "Google Feed", href: "/feeds/google-merchant.xml" },
            { label: "Bing Feed", href: "/feeds/bing-merchant.tsv" },
          ].map(link => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D8CABB] bg-[#F7F2E8] hover:border-[#211E1B]"
            >
              <span>{link.label}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          ))}
          <button
            type="button"
            disabled={pingMut.isPending}
            onClick={async () => {
              const res = await pingMut.mutateAsync();
              toast.success(
                res.ok && !res.skipped
                  ? `IndexNow pinged ${res.urlsCount} core URLs (HTTP ${res.status})`
                  : res.reason || "IndexNow ping completed"
              );
            }}
            className="studio-btn-primary min-h-[34px] px-3 text-xs"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ping IndexNow</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-[#FFFCF6] border border-[#D8CABB] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-[#62584E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={e => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Filter machines by name, slug, SKU…"
            className="w-full min-h-[38px] pl-9 pr-3 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={onlyIssues}
            onChange={e => {
              setOnlyIssues(e.target.checked);
              setPage(1);
            }}
            className="accent-[#A34F2A]"
          />
          <span>Show only machines with SEO/Snippet opportunities</span>
        </label>
      </div>

      {/* Audit Table */}
      <div className="bg-[#FFFCF6] border border-[#D8CABB] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#D8CABB] bg-[#F7F2E8] text-[0.68rem] uppercase tracking-[0.12em] text-[#62584E]">
              <th className="p-3">Machine</th>
              <th className="p-3">Snippet Score</th>
              <th className="p-3">Structured Coverage</th>
              <th className="p-3">Opportunities</th>
              <th className="p-3 text-right">Edit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D8CABB]/70">
            {items.map(row => (
              <tr key={row.id}>
                <td className="p-3 max-w-[280px]">
                  <p className="font-medium text-[#211E1B] truncate">{row.name}</p>
                  <a
                    href={`/product/${row.slug}.md`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[0.68rem] text-[#A34F2A] hover:underline"
                  >
                    /product/{row.slug}.md
                  </a>
                </td>
                <td className="p-3">
                  <span
                    className={`px-2 py-0.5 font-semibold tabular-nums border ${
                      row.score >= 85
                        ? "bg-[#2F5E3F]/10 text-[#2F5E3F] border-[#2F5E3F]/30"
                        : row.score >= 70
                          ? "bg-[#A34F2A]/10 text-[#A34F2A] border-[#A34F2A]/30"
                          : "bg-[#9A2C22]/10 text-[#9A2C22] border-[#9A2C22]/30"
                    }`}
                  >
                    {row.score}/100
                  </span>
                </td>
                <td className="p-3 text-[0.7rem] text-[#62584E] space-x-1.5 whitespace-nowrap">
                  <span>{row.specsCount} specs</span>·<span>{row.faqsCount} FAQs</span>·
                  <span>{row.offerBlocksCount} offers</span>
                  {row.hasMerchantJsonLd && <span>· JSON-LD ✓</span>}
                </td>
                <td className="p-3 text-[0.7rem] text-[#62584E]">
                  {row.issues.length === 0 ? (
                    <span className="text-[#2F5E3F] font-medium">Optimized ✓</span>
                  ) : (
                    row.issues.join(" · ")
                  )}
                </td>
                <td className="p-3 text-right">
                  <button
                    type="button"
                    onClick={async () => {
                      const full = await utils.admin.inventory.byId.fetch({ id: row.id });
                      setEditing({
                        id: full.id,
                        name: full.name,
                        seoTitle: full.seoTitle ?? "",
                        seoDescription: full.seoDescription ?? "",
                        merchantJsonLd: full.merchantJsonLd ?? "",
                      });
                    }}
                    className="p-1.5 border border-[#D8CABB] hover:border-[#A34F2A]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Inline Quick SEO Editor Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#211E1B]/50" onClick={() => setEditing(null)} />
          <form
            onSubmit={async e => {
              e.preventDefault();
              try {
                await quickSaveMut.mutateAsync({
                  productId: editing.id,
                  seoTitle: editing.seoTitle.trim() || null,
                  seoDescription: editing.seoDescription.trim() || null,
                  merchantJsonLd: editing.merchantJsonLd.trim() || null,
                });
                toast.success(`Updated SEO metadata for ${editing.name}`);
                setEditing(null);
                utils.admin.seo.audit.invalidate();
                utils.admin.dashboard.invalidate();
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Failed to save SEO update");
              }
            }}
            className="relative z-10 bg-[#FFFCF6] border border-[#D8CABB] p-6 max-w-2xl w-full space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-2xl text-[#211E1B] truncate">{editing.name}</h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-[#62584E] mb-1">
                SEO Title ({editing.seoTitle.length} chars)
              </label>
              <input
                value={editing.seoTitle}
                onChange={e => setEditing({ ...editing, seoTitle: e.target.value })}
                className="w-full min-h-[38px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div>
              <label className="block text-[#62584E] mb-1">
                SEO Meta Description ({editing.seoDescription.length} chars)
              </label>
              <textarea
                rows={3}
                value={editing.seoDescription}
                onChange={e => setEditing({ ...editing, seoDescription: e.target.value })}
                className="w-full p-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div>
              <label className="block text-[#62584E] mb-1">Merchant Schema.org JSON-LD</label>
              <textarea
                rows={6}
                value={editing.merchantJsonLd}
                onChange={e => setEditing({ ...editing, merchantJsonLd: e.target.value })}
                className="w-full p-2.5 bg-[#F7F2E8] border border-[#D8CABB] font-mono"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="studio-btn-outline">
                Cancel
              </button>
              <button type="submit" disabled={quickSaveMut.isPending} className="studio-btn-primary">
                {quickSaveMut.isPending ? "Saving…" : "Save SEO Snippets"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =========================== AUDIT TRAIL =========================== */
export function AdminAuditView() {
  const [entityType, setEntityType] = useState("all");
  const query = trpc.admin.auditLogs.useQuery({ entityType, limit: 150 });

  return (
    <div className="space-y-4">
      <div className="bg-[#FFFCF6] border border-[#D8CABB] p-4 flex items-center gap-3 text-xs">
        <label className="font-medium text-[#62584E]">Filter Entity:</label>
        <select
          value={entityType}
          onChange={e => setEntityType(e.target.value)}
          className="min-h-[38px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
        >
          <option value="all">All Activities</option>
          <option value="product">Products & Inventory</option>
          <option value="order">Orders (OMS)</option>
          <option value="quote">B2B Quotes</option>
          <option value="coupon">Coupons</option>
          <option value="customer">Customers & Roles</option>
          <option value="settings">Store Settings</option>
        </select>
      </div>

      <div className="bg-[#FFFCF6] border border-[#D8CABB] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#D8CABB] bg-[#F7F2E8] text-[0.68rem] uppercase tracking-[0.12em] text-[#62584E]">
              <th className="p-3">Time</th>
              <th className="p-3">Admin</th>
              <th className="p-3">Action</th>
              <th className="p-3">Entity</th>
              <th className="p-3">Summary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D8CABB]/70">
            {(query.data?.length ?? 0) === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-[#62584E]">
                  No admin audit events recorded yet.
                </td>
              </tr>
            ) : (
              query.data!.map(log => (
                <tr key={log.id}>
                  <td className="p-3 tabular-nums text-[#62584E] whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString("en-IN")}
                  </td>
                  <td className="p-3 font-medium text-[#211E1B]">{log.actorName || "System"}</td>
                  <td className="p-3 font-mono text-[0.7rem] text-[#A34F2A]">{log.action}</td>
                  <td className="p-3 uppercase text-[0.68rem] text-[#62584E]">
                    {log.entityType}
                    {log.entityId ? ` #${log.entityId}` : ""}
                  </td>
                  <td className="p-3 text-[#211E1B]">{log.summary}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
