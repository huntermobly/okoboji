import React, { useMemo, useState } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type {
  Product,
  ProductFaq,
  ProductOfferBlock,
  ProductSpec,
} from "../../../../drizzle/schema";
import { ALL_PROCESSES } from "../../../../shared/catalog";

type EditorTab = "core" | "inventory" | "metadata" | "seo";

interface ProductFormState {
  name: string;
  slug: string;
  sku: string;
  modelName: string;
  brand: string;
  primaryProcess: string;
  categoryPath: string;
  subCategory: string;
  regularPriceInr: string;
  salePriceInr: string;
  costPriceInr: string;
  stockStatus: "in_stock" | "backorder" | "quote_only" | "unavailable";
  stockQty: string;
  lowStockThreshold: string;
  reorderPoint: string;
  backordersAllowed: boolean;
  taxStatus: string;
  warehouseLocation: string;
  supplierName: string;
  driveType: string;
  workingWidthMm: string;
  maxThickness: string;
  sheetSize: string;
  weightKg: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  footprintMm: string;
  powerSpec: string;
  speedSpec: string;
  shortDescription: string;
  description: string;
  videoUrl: string;
  imagesText: string;
  specs: ProductSpec[];
  keyFeatures: string[];
  faqs: ProductFaq[];
  offerBlocks: ProductOfferBlock[];
  whatsappNumber: string;
  whatsappMessage: string;
  liveDemoText: string;
  liveDemoWhatsapp: string;
  liveDemoMessage: string;
  brandLogoUrl: string;
  showroomText: string;
  showroomUrl: string;
  seoTitle: string;
  seoDescription: string;
  merchantJsonLd: string;
  gmcCondition: string;
  searchKeywords: string;
  published: boolean;
  featured: boolean;
}

function buildInitialState(product?: Product | null): ProductFormState {
  return {
    name: product?.name ?? "",
    slug: product?.slug ?? "",
    sku: product?.sku ?? "",
    modelName: product?.modelName ?? "",
    brand: product?.brand ?? "Okoboji",
    primaryProcess: product?.primaryProcess ?? "cutting",
    categoryPath: product?.categoryPath ?? "Paper Cutting Machines",
    subCategory: product?.subCategory ?? "",
    regularPriceInr: product?.regularPriceInr != null ? String(product.regularPriceInr) : "",
    salePriceInr: product?.salePriceInr != null ? String(product.salePriceInr) : "",
    costPriceInr: product?.costPriceInr != null ? String(product.costPriceInr) : "",
    stockStatus: product?.stockStatus ?? "in_stock",
    stockQty: String(product?.stockQty ?? 5),
    lowStockThreshold: String(product?.lowStockThreshold ?? 3),
    reorderPoint: String(product?.reorderPoint ?? 5),
    backordersAllowed: Boolean(product?.backordersAllowed),
    taxStatus: product?.taxStatus ?? "taxable",
    warehouseLocation: product?.warehouseLocation ?? "",
    supplierName: product?.supplierName ?? "",
    driveType: product?.driveType ?? "",
    workingWidthMm: product?.workingWidthMm != null ? String(product.workingWidthMm) : "",
    maxThickness: product?.maxThickness ?? "",
    sheetSize: product?.sheetSize ?? "",
    weightKg: product?.weightKg ?? "",
    lengthCm: product?.lengthCm ?? "",
    widthCm: product?.widthCm ?? "",
    heightCm: product?.heightCm ?? "",
    footprintMm: product?.footprintMm ?? "",
    powerSpec: product?.powerSpec ?? "",
    speedSpec: product?.speedSpec ?? "",
    shortDescription: product?.shortDescription ?? "",
    description: product?.description ?? "",
    videoUrl: product?.videoUrl ?? "",
    imagesText: (product?.imagesJson ?? []).join("\n"),
    specs: Array.isArray(product?.specsJson) ? product.specsJson : [],
    keyFeatures: Array.isArray(product?.keyFeaturesJson) ? product.keyFeaturesJson : [],
    faqs: Array.isArray(product?.faqsJson) ? product.faqsJson : [],
    offerBlocks: Array.isArray(product?.offerBlocksJson) ? product.offerBlocksJson : [],
    whatsappNumber: product?.whatsappNumber ?? "",
    whatsappMessage: product?.whatsappMessage ?? "",
    liveDemoText: product?.liveDemoText ?? "Live demo",
    liveDemoWhatsapp: product?.liveDemoWhatsapp ?? "",
    liveDemoMessage: product?.liveDemoMessage ?? "",
    brandLogoUrl: product?.brandLogoUrl ?? "",
    showroomText: product?.showroomText ?? "Visit Our Showroom",
    showroomUrl: product?.showroomUrl ?? "",
    seoTitle: product?.seoTitle ?? "",
    seoDescription: product?.seoDescription ?? "",
    merchantJsonLd: product?.merchantJsonLd ?? "",
    gmcCondition: product?.gmcCondition ?? "new",
    searchKeywords: product?.searchKeywords ?? "",
    published: product ? Boolean(product.published) : true,
    featured: Boolean(product?.featured),
  };
}

function parseIntOrNull(val: string): number | null {
  const cleaned = val.trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

export function ProductEditorDrawer({
  product,
  onClose,
  onSaved,
}: {
  product: Product | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(product);
  const [tab, setTab] = useState<EditorTab>("core");
  const [form, setForm] = useState<ProductFormState>(() => buildInitialState(product));
  const createMut = trpc.admin.inventory.create.useMutation();
  const updateMut = trpc.admin.inventory.update.useMutation();

  const jsonLdError = useMemo(() => {
    if (!form.merchantJsonLd.trim()) return null;
    try {
      JSON.parse(form.merchantJsonLd);
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : "Invalid JSON";
    }
  }, [form.merchantJsonLd]);

  const marginPct = useMemo(() => {
    const sell = parseIntOrNull(form.salePriceInr) ?? parseIntOrNull(form.regularPriceInr);
    const cost = parseIntOrNull(form.costPriceInr);
    if (!sell || !cost || sell <= 0) return null;
    return Math.round(((sell - cost) / sell) * 1000) / 10;
  }, [form.regularPriceInr, form.salePriceInr, form.costPriceInr]);

  const setField = <K extends keyof ProductFormState>(key: K, value: ProductFormState[K]) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Product name is required.");
      return;
    }
    if (jsonLdError) {
      toast.error("Fix Merchant JSON-LD syntax error before saving.");
      setTab("seo");
      return;
    }

    const payload = {
      name: form.name.trim(),
      slug: form.slug.trim() || undefined,
      sku: form.sku.trim() || null,
      modelName: form.modelName.trim() || null,
      brand: form.brand.trim() || "Okoboji",
      primaryProcess: form.primaryProcess,
      categoryPath: form.categoryPath.trim() || "Paper Finishing Machines",
      subCategory: form.subCategory.trim() || null,
      driveType: form.driveType.trim() || null,
      workingWidthMm: parseIntOrNull(form.workingWidthMm),
      maxThickness: form.maxThickness.trim() || null,
      sheetSize: form.sheetSize.trim() || null,
      weightKg: form.weightKg.trim() || null,
      lengthCm: form.lengthCm.trim() || null,
      widthCm: form.widthCm.trim() || null,
      heightCm: form.heightCm.trim() || null,
      footprintMm: form.footprintMm.trim() || null,
      powerSpec: form.powerSpec.trim() || null,
      speedSpec: form.speedSpec.trim() || null,
      shortDescription: form.shortDescription.trim() || null,
      description: form.description.trim() || null,
      regularPriceInr: parseIntOrNull(form.regularPriceInr),
      salePriceInr: parseIntOrNull(form.salePriceInr),
      costPriceInr: parseIntOrNull(form.costPriceInr),
      stockStatus: form.stockStatus,
      stockQty: parseIntOrNull(form.stockQty) ?? 0,
      lowStockThreshold: parseIntOrNull(form.lowStockThreshold) ?? 3,
      reorderPoint: parseIntOrNull(form.reorderPoint) ?? 5,
      backordersAllowed: form.backordersAllowed,
      taxStatus: form.taxStatus || "taxable",
      warehouseLocation: form.warehouseLocation.trim() || null,
      supplierName: form.supplierName.trim() || null,
      imagesJson: form.imagesText
        .split(/\r?\n/)
        .map(s => s.trim())
        .filter(Boolean),
      videoUrl: form.videoUrl.trim() || null,
      specsJson: form.specs.filter(s => s.label.trim() && s.value.trim()),
      keyFeaturesJson: form.keyFeatures.map(f => f.trim()).filter(Boolean),
      faqsJson: form.faqs.filter(f => f.q.trim() && f.a.trim()),
      offerBlocksJson: form.offerBlocks.filter(b => b.label.trim()),
      whatsappNumber: form.whatsappNumber.trim() || null,
      whatsappMessage: form.whatsappMessage.trim() || null,
      liveDemoText: form.liveDemoText.trim() || null,
      liveDemoWhatsapp: form.liveDemoWhatsapp.trim() || null,
      liveDemoMessage: form.liveDemoMessage.trim() || null,
      brandLogoUrl: form.brandLogoUrl.trim() || null,
      showroomText: form.showroomText.trim() || null,
      showroomUrl: form.showroomUrl.trim() || null,
      seoTitle: form.seoTitle.trim() || null,
      seoDescription: form.seoDescription.trim() || null,
      merchantJsonLd: form.merchantJsonLd.trim() || null,
      gmcCondition: form.gmcCondition.trim() || "new",
      searchKeywords: form.searchKeywords.trim() || null,
      published: form.published,
      featured: form.featured,
    };

    try {
      if (isEdit && product) {
        await updateMut.mutateAsync({ id: product.id, data: payload });
        toast.success(`Updated ${payload.name}`);
      } else {
        await createMut.mutateAsync(payload);
        toast.success(`Created ${payload.name}`);
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save product");
    }
  };

  const busy = createMut.isPending || updateMut.isPending;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-[#211E1B]/50" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-3xl bg-[#FFFCF6] border-l border-[#D8CABB] h-full flex flex-col shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-[#D8CABB] bg-[#F7F2E8] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[0.68rem] uppercase tracking-[0.14em] text-[#A34F2A] font-semibold">
              {isEdit ? `Edit Machinery SKU #${product?.id}` : "Create New Machinery SKU"}
            </p>
            <h2 className="font-editorial text-2xl text-[#211E1B] truncate">
              {form.name || "New Paper Finishing Machine"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#62584E] hover:text-[#211E1B]"
            aria-label="Close editor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 border-b border-[#D8CABB] flex gap-1 overflow-x-auto bg-[#FFFCF6]">
          {(
            [
              { id: "core", label: "Core & Pricing" },
              { id: "inventory", label: "Inventory & Dimensions" },
              { id: "metadata", label: "Specs, FAQs & Offer Blocks" },
              { id: "seo", label: "WhatsApp & SEO / JSON-LD" },
            ] as const
          ).map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-3 text-xs font-semibold uppercase tracking-[0.08em] border-b-2 whitespace-nowrap transition-colors ${
                tab === t.id
                  ? "border-[#A34F2A] text-[#A34F2A]"
                  : "border-transparent text-[#62584E] hover:text-[#211E1B]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Form Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
          {tab === "core" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Machine Name *
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={e => setField("name", e.target.value)}
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">URL Slug</label>
                  <input
                    value={form.slug}
                    onChange={e => setField("slug", e.target.value)}
                    placeholder="auto-generated-from-name"
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">SKU</label>
                  <input
                    value={form.sku}
                    onChange={e => setField("sku", e.target.value)}
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">Model Name</label>
                  <input
                    value={form.modelName}
                    onChange={e => setField("modelName", e.target.value)}
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">Brand</label>
                  <input
                    value={form.brand}
                    onChange={e => setField("brand", e.target.value)}
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Primary Finishing Process
                  </label>
                  <select
                    value={form.primaryProcess}
                    onChange={e => setField("primaryProcess", e.target.value)}
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  >
                    {ALL_PROCESSES.map(p => (
                      <option key={p.slug} value={p.slug}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Category Path (CSV Hierarchy)
                  </label>
                  <input
                    value={form.categoryPath}
                    onChange={e => setField("categoryPath", e.target.value)}
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
              </div>

              {/* Pricing & Margin */}
              <div className="p-4 bg-[#F7F2E8]/70 border border-[#D8CABB] space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs uppercase tracking-[0.12em] font-semibold text-[#211E1B]">
                    Pricing & Cost Structure (INR)
                  </p>
                  {marginPct !== null && (
                    <span className="text-xs font-semibold text-[#2F5E3F] tabular-nums">
                      Gross Margin: {marginPct}%
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-[#62584E] mb-1">Regular Price (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={form.regularPriceInr}
                      onChange={e => setField("regularPriceInr", e.target.value)}
                      className="w-full min-h-[40px] px-3 bg-[#FFFCF6] border border-[#D8CABB] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#62584E] mb-1">Sale Price (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={form.salePriceInr}
                      onChange={e => setField("salePriceInr", e.target.value)}
                      className="w-full min-h-[40px] px-3 bg-[#FFFCF6] border border-[#D8CABB] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#62584E] mb-1">Cost Price / COGS (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={form.costPriceInr}
                      onChange={e => setField("costPriceInr", e.target.value)}
                      className="w-full min-h-[40px] px-3 bg-[#FFFCF6] border border-[#D8CABB] tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-6">
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.published}
                    onChange={e => setField("published", e.target.checked)}
                    className="accent-[#A34F2A]"
                  />
                  <span>Published on live storefront & XML sitemaps</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={e => setField("featured", e.target.checked)}
                    className="accent-[#A34F2A]"
                  />
                  <span>Featured machine on homepage</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#62584E] mb-1">
                  Short Description (GEO Lead Summary)
                </label>
                <textarea
                  rows={3}
                  value={form.shortDescription}
                  onChange={e => setField("shortDescription", e.target.value)}
                  className="w-full p-3 bg-[#F7F2E8] border border-[#D8CABB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#62584E] mb-1">
                  Full Machine Description
                </label>
                <textarea
                  rows={5}
                  value={form.description}
                  onChange={e => setField("description", e.target.value)}
                  className="w-full p-3 bg-[#F7F2E8] border border-[#D8CABB]"
                />
              </div>
            </>
          )}

          {tab === "inventory" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Stock Status
                  </label>
                  <select
                    value={form.stockStatus}
                    onChange={e =>
                      setField("stockStatus", e.target.value as ProductFormState["stockStatus"])
                    }
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  >
                    <option value="in_stock">In Stock</option>
                    <option value="backorder">Backorder / On Order</option>
                    <option value="quote_only">Quote Only</option>
                    <option value="unavailable">Unavailable / Out of Stock</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Stock Quantity (Units)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.stockQty}
                    onChange={e => setField("stockQty", e.target.value)}
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Low-Stock Alert Threshold
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.lowStockThreshold}
                    onChange={e => setField("lowStockThreshold", e.target.value)}
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Reorder Point
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.reorderPoint}
                    onChange={e => setField("reorderPoint", e.target.value)}
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Warehouse / Showroom Bin
                  </label>
                  <input
                    value={form.warehouseLocation}
                    onChange={e => setField("warehouseLocation", e.target.value)}
                    placeholder="e.g. Delhi Okhla Bay A-2"
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Supplier / OEM Source
                  </label>
                  <input
                    value={form.supplierName}
                    onChange={e => setField("supplierName", e.target.value)}
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.backordersAllowed}
                  onChange={e => setField("backordersAllowed", e.target.checked)}
                  className="accent-[#A34F2A]"
                />
                <span>Allow backorders when quantity reaches zero</span>
              </label>

              <div className="pt-3 border-t border-[#D8CABB] space-y-3">
                <p className="text-xs uppercase tracking-[0.12em] font-semibold text-[#211E1B]">
                  Physical Dimensions & Technical Parameters (CSV Enriched)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs text-[#62584E] mb-1">Weight (kg)</label>
                    <input
                      value={form.weightKg}
                      onChange={e => setField("weightKg", e.target.value)}
                      className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#62584E] mb-1">Length (cm)</label>
                    <input
                      value={form.lengthCm}
                      onChange={e => setField("lengthCm", e.target.value)}
                      className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#62584E] mb-1">Width (cm)</label>
                    <input
                      value={form.widthCm}
                      onChange={e => setField("widthCm", e.target.value)}
                      className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#62584E] mb-1">Height (cm)</label>
                    <input
                      value={form.heightCm}
                      onChange={e => setField("heightCm", e.target.value)}
                      className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#62584E] mb-1">Working Width (mm)</label>
                    <input
                      type="number"
                      value={form.workingWidthMm}
                      onChange={e => setField("workingWidthMm", e.target.value)}
                      className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#62584E] mb-1">Drive Type</label>
                    <input
                      value={form.driveType}
                      onChange={e => setField("driveType", e.target.value)}
                      placeholder="Hydraulic / Electric"
                      className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#62584E] mb-1">Sheet Size</label>
                    <input
                      value={form.sheetSize}
                      onChange={e => setField("sheetSize", e.target.value)}
                      placeholder="A3+ / SRA3"
                      className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#62584E] mb-1">Max Thickness</label>
                    <input
                      value={form.maxThickness}
                      onChange={e => setField("maxThickness", e.target.value)}
                      className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-[#62584E] mb-1">Power / Voltage</label>
                    <input
                      value={form.powerSpec}
                      onChange={e => setField("powerSpec", e.target.value)}
                      className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-[#62584E] mb-1">Speed Spec</label>
                    <input
                      value={form.speedSpec}
                      onChange={e => setField("speedSpec", e.target.value)}
                      className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === "metadata" && (
            <>
              {/* Offer Blocks (Live demo, Insurance, Finance, Service) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs uppercase tracking-[0.12em] font-semibold text-[#211E1B]">
                    Storefront Offer Blocks (CSV Enriched)
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setField("offerBlocks", [
                        ...form.offerBlocks,
                        { label: "Live demo", whatsappNumber: form.whatsappNumber, whatsappMessage: "" },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs text-[#A34F2A] font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add block
                  </button>
                </div>
                {form.offerBlocks.map((blk, i) => (
                  <div
                    key={i}
                    className="p-3 bg-[#F7F2E8] border border-[#D8CABB] grid grid-cols-1 sm:grid-cols-12 gap-2 items-start"
                  >
                    <input
                      value={blk.label}
                      onChange={e => {
                        const next = [...form.offerBlocks];
                        next[i] = { ...blk, label: e.target.value };
                        setField("offerBlocks", next);
                      }}
                      placeholder="Label (e.g. Finance, Insurance)"
                      className="sm:col-span-3 px-2 py-1.5 bg-[#FFFCF6] border border-[#D8CABB] text-xs"
                    />
                    <input
                      value={blk.whatsappNumber ?? ""}
                      onChange={e => {
                        const next = [...form.offerBlocks];
                        next[i] = { ...blk, whatsappNumber: e.target.value };
                        setField("offerBlocks", next);
                      }}
                      placeholder="WhatsApp #"
                      className="sm:col-span-3 px-2 py-1.5 bg-[#FFFCF6] border border-[#D8CABB] text-xs"
                    />
                    <input
                      value={blk.whatsappMessage ?? ""}
                      onChange={e => {
                        const next = [...form.offerBlocks];
                        next[i] = { ...blk, whatsappMessage: e.target.value };
                        setField("offerBlocks", next);
                      }}
                      placeholder="WhatsApp message template"
                      className="sm:col-span-5 px-2 py-1.5 bg-[#FFFCF6] border border-[#D8CABB] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setField(
                          "offerBlocks",
                          form.offerBlocks.filter((_, idx) => idx !== i)
                        )
                      }
                      className="sm:col-span-1 p-1.5 text-[#9A2C22] hover:bg-[#9A2C22]/10"
                      aria-label="Remove offer block"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Technical Specs JSON */}
              <div className="space-y-2.5 pt-3 border-t border-[#D8CABB]">
                <div className="flex items-center justify-between">
                  <p className="text-xs uppercase tracking-[0.12em] font-semibold text-[#211E1B]">
                    Technical Specifications Table ({form.specs.length})
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setField("specs", [
                        ...form.specs,
                        { label: "", value: "", key: `spec_${Date.now()}` },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs text-[#A34F2A] font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add spec
                  </button>
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {form.specs.map((spec, i) => (
                    <div key={i} className="grid grid-cols-12 gap-2">
                      <input
                        value={spec.label}
                        onChange={e => {
                          const next = [...form.specs];
                          next[i] = {
                            ...spec,
                            label: e.target.value,
                            key: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "_") || spec.key,
                          };
                          setField("specs", next);
                        }}
                        placeholder="Spec label"
                        className="col-span-5 px-2.5 py-1.5 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
                      />
                      <input
                        value={spec.value}
                        onChange={e => {
                          const next = [...form.specs];
                          next[i] = { ...spec, value: e.target.value };
                          setField("specs", next);
                        }}
                        placeholder="Value"
                        className="col-span-6 px-2.5 py-1.5 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setField(
                            "specs",
                            form.specs.filter((_, idx) => idx !== i)
                          )
                        }
                        className="col-span-1 p-1.5 text-[#9A2C22]"
                        aria-label="Remove spec"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* FAQs */}
              <div className="space-y-2.5 pt-3 border-t border-[#D8CABB]">
                <div className="flex items-center justify-between">
                  <p className="text-xs uppercase tracking-[0.12em] font-semibold text-[#211E1B]">
                    Structured FAQPage Snippets ({form.faqs.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => setField("faqs", [...form.faqs, { q: "", a: "" }])}
                    className="inline-flex items-center gap-1 text-xs text-[#A34F2A] font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add FAQ
                  </button>
                </div>
                {form.faqs.map((faq, i) => (
                  <div key={i} className="p-3 bg-[#F7F2E8] border border-[#D8CABB] space-y-2">
                    <div className="flex gap-2">
                      <input
                        value={faq.q}
                        onChange={e => {
                          const next = [...form.faqs];
                          next[i] = { ...faq, q: e.target.value };
                          setField("faqs", next);
                        }}
                        placeholder="Question"
                        className="flex-1 px-2.5 py-1.5 bg-[#FFFCF6] border border-[#D8CABB] text-xs font-medium"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setField(
                            "faqs",
                            form.faqs.filter((_, idx) => idx !== i)
                          )
                        }
                        className="p-1.5 text-[#9A2C22]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={faq.a}
                      onChange={e => {
                        const next = [...form.faqs];
                        next[i] = { ...faq, a: e.target.value };
                        setField("faqs", next);
                      }}
                      placeholder="Answer"
                      className="w-full px-2.5 py-1.5 bg-[#FFFCF6] border border-[#D8CABB] text-xs"
                    />
                  </div>
                ))}
              </div>

              {/* Media */}
              <div className="grid grid-cols-1 gap-3 pt-3 border-t border-[#D8CABB]">
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Product Image URLs (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={form.imagesText}
                    onChange={e => setField("imagesText", e.target.value)}
                    className="w-full p-2.5 bg-[#F7F2E8] border border-[#D8CABB] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Demo Video URL (YouTube / MP4)
                  </label>
                  <input
                    value={form.videoUrl}
                    onChange={e => setField("videoUrl", e.target.value)}
                    className="w-full min-h-[38px] px-3 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
                  />
                </div>
              </div>
            </>
          )}

          {tab === "seo" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Sales WhatsApp Number
                  </label>
                  <input
                    value={form.whatsappNumber}
                    onChange={e => setField("whatsappNumber", e.target.value)}
                    className="w-full min-h-[38px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Live Demo CTA Label
                  </label>
                  <input
                    value={form.liveDemoText}
                    onChange={e => setField("liveDemoText", e.target.value)}
                    className="w-full min-h-[38px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    WhatsApp Message Template (supports {"{product_name}"} & {"{product_url}"})
                  </label>
                  <input
                    value={form.whatsappMessage}
                    onChange={e => setField("whatsappMessage", e.target.value)}
                    className="w-full min-h-[38px] px-3 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#62584E] mb-1">
                    Live Demo Message Template
                  </label>
                  <input
                    value={form.liveDemoMessage}
                    onChange={e => setField("liveDemoMessage", e.target.value)}
                    className="w-full min-h-[38px] px-3 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#D8CABB] space-y-4">
                <p className="text-xs uppercase tracking-[0.12em] font-semibold text-[#211E1B]">
                  On-Site SEO & AI Search Snippets
                </p>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label className="font-medium text-[#62584E]">SEO Title Tag</label>
                    <span
                      className={`tabular-nums ${
                        form.seoTitle.length > 65 ? "text-[#A34F2A]" : "text-[#62584E]"
                      }`}
                    >
                      {form.seoTitle.length} chars (target 35–65)
                    </span>
                  </div>
                  <input
                    value={form.seoTitle}
                    onChange={e => setField("seoTitle", e.target.value)}
                    className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label className="font-medium text-[#62584E]">SEO Meta Description</label>
                    <span
                      className={`tabular-nums ${
                        form.seoDescription.length > 165 ? "text-[#A34F2A]" : "text-[#62584E]"
                      }`}
                    >
                      {form.seoDescription.length} chars (target 120–160)
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    value={form.seoDescription}
                    onChange={e => setField("seoDescription", e.target.value)}
                    className="w-full p-3 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#62584E] mb-1">
                      Google Merchant Condition
                    </label>
                    <select
                      value={form.gmcCondition}
                      onChange={e => setField("gmcCondition", e.target.value)}
                      className="w-full min-h-[38px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                    >
                      <option value="new">new</option>
                      <option value="refurbished">refurbished</option>
                      <option value="used">used</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#62584E] mb-1">
                      Search Keywords
                    </label>
                    <input
                      value={form.searchKeywords}
                      onChange={e => setField("searchKeywords", e.target.value)}
                      className="w-full min-h-[38px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[#62584E]">
                      Custom Schema.org Merchant JSON-LD (from WooCommerce CSV)
                    </label>
                    {jsonLdError ? (
                      <span className="text-xs text-[#9A2C22]">Invalid JSON</span>
                    ) : form.merchantJsonLd.trim() ? (
                      <span className="text-xs text-[#2F5E3F]">Valid JSON-LD</span>
                    ) : null}
                  </div>
                  <textarea
                    rows={8}
                    value={form.merchantJsonLd}
                    onChange={e => setField("merchantJsonLd", e.target.value)}
                    placeholder='{"@context": "https://schema.org", "@type": "Product", ...}'
                    className={`w-full p-3 bg-[#F7F2E8] border font-mono text-xs ${
                      jsonLdError ? "border-[#9A2C22]" : "border-[#D8CABB]"
                    }`}
                  />
                  {jsonLdError && <p className="text-xs text-[#9A2C22] mt-1">{jsonLdError}</p>}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#D8CABB] bg-[#F7F2E8] flex items-center justify-end gap-3">
          <button type="button" onClick={onClose} className="studio-btn-outline">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="studio-btn-primary">
            {busy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving…</span>
              </>
            ) : (
              <span>{isEdit ? "Save Changes" : "Create Machine"}</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
