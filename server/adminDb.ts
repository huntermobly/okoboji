import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  adminActivityLogs,
  coupons,
  inventoryTransactions,
  orderEvents,
  orderItems,
  orders,
  products,
  quoteRequests,
  stockAlerts,
  users,
  type Coupon,
  type InsertProduct,
  type Product,
  type ProductFaq,
  type ProductOfferBlock,
  type ProductSpec,
} from "../drizzle/schema";
import { ALL_PROCESSES, resolveBuyAction } from "../shared/catalog";
import { slugifyProductName } from "../scripts/import-wordpress-csv";
import { getDb } from "./db";
import {
  adjustProductStock,
  deriveInStock,
  reconcileProductStockAlert,
  type AdminActor,
  type StockStatusValue,
} from "./inventoryService";
import { getSearchAnalyticsSummary } from "./searchEngine";
import { getStoreSettings } from "./settingsService";

// ============================================================================
// SEO / GEO SNIPPET COMPLETENESS SCORING
// ============================================================================

export interface ProductSeoAuditRow {
  id: number;
  wpId: number;
  slug: string;
  sku: string | null;
  name: string;
  primaryProcess: string;
  published: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  hasMerchantJsonLd: boolean;
  specsCount: number;
  faqsCount: number;
  offerBlocksCount: number;
  imagesCount: number;
  score: number;
  issues: string[];
}

export function scoreProductSeo(p: Product): ProductSeoAuditRow {
  let score = 0;
  const issues: string[] = [];

  const titleLen = (p.seoTitle || "").trim().length;
  if (titleLen >= 25 && titleLen <= 70) {
    score += 20;
  } else if (titleLen > 0) {
    score += 12;
    issues.push(titleLen < 25 ? "SEO title short (<25 chars)" : "SEO title long (>70 chars)");
  } else {
    issues.push("Missing custom SEO title (using fallback)");
  }

  const descLen = (p.seoDescription || "").trim().length;
  if (descLen >= 70 && descLen <= 170) {
    score += 20;
  } else if (descLen > 0) {
    score += 12;
    issues.push(descLen < 70 ? "Meta description short (<70 chars)" : "Meta description long (>170 chars)");
  } else {
    issues.push("Missing custom SEO description");
  }

  const specsCount = Array.isArray(p.specsJson) ? p.specsJson.length : 0;
  if (specsCount >= 3) {
    score += 15;
  } else if (specsCount > 0) {
    score += 8;
    issues.push("Fewer than 3 structured technical specs");
  } else {
    issues.push("No structured specs");
  }

  const faqsCount = Array.isArray(p.faqsJson) ? p.faqsJson.length : 0;
  if (faqsCount >= 2) {
    score += 15;
  } else if (faqsCount === 1) {
    score += 8;
    issues.push("Only 1 product FAQ snippet");
  } else {
    issues.push("Using fallback FAQs (add product-specific FAQs)");
  }

  const hasMerchantJsonLd = Boolean(p.merchantJsonLd && p.merchantJsonLd.trim().length > 20);
  if (hasMerchantJsonLd) {
    score += 15;
  } else {
    issues.push("No custom Merchant JSON-LD override");
  }

  const imagesCount = Array.isArray(p.imagesJson) ? p.imagesJson.length : 0;
  if (imagesCount >= 1) {
    score += 15;
  } else {
    issues.push("Missing product imagery");
  }

  return {
    id: p.id,
    wpId: p.wpId,
    slug: p.slug,
    sku: p.sku,
    name: p.name,
    primaryProcess: p.primaryProcess,
    published: p.published,
    seoTitle: p.seoTitle,
    seoDescription: p.seoDescription,
    hasMerchantJsonLd,
    specsCount,
    faqsCount,
    offerBlocksCount: Array.isArray(p.offerBlocksJson) ? p.offerBlocksJson.length : 0,
    imagesCount,
    score,
    issues,
  };
}

// ============================================================================
// EXECUTIVE DASHBOARD SUMMARY
// ============================================================================

export async function getDashboardSummary() {
  const db = await getDb();
  if (!db) {
    throw new Error("Database unavailable");
  }

  const [
    allProducts,
    allOrders,
    allQuotes,
    allUsers,
    allCoupons,
    openAlerts,
    recentAudit,
    recentLedger,
    settings,
  ] = await Promise.all([
    db.select().from(products),
    db.select().from(orders).orderBy(desc(orders.createdAt)),
    db.select().from(quoteRequests).orderBy(desc(quoteRequests.createdAt)),
    db.select().from(users),
    db.select().from(coupons),
    db
      .select()
      .from(stockAlerts)
      .where(inArray(stockAlerts.status, ["open", "acknowledged"]))
      .orderBy(desc(stockAlerts.updatedAt)),
    db
      .select()
      .from(adminActivityLogs)
      .orderBy(desc(adminActivityLogs.createdAt))
      .limit(10),
    db
      .select()
      .from(inventoryTransactions)
      .orderBy(desc(inventoryTransactions.createdAt))
      .limit(8),
    getStoreSettings(),
  ]);

  const searchAnalytics = await getSearchAnalyticsSummary();

  // Order & Revenue metrics
  const confirmedOrders = allOrders.filter(o => o.orderStatus === "confirmed");
  const pendingOrders = allOrders.filter(o => o.orderStatus === "pending_payment");
  const unfulfilledOrders = allOrders.filter(
    o =>
      o.orderStatus === "confirmed" &&
      (o.fulfillmentStatus === "unfulfilled" || o.fulfillmentStatus === "processing")
  );
  const confirmedRevenueInr = confirmedOrders.reduce((acc, o) => acc + (o.totalInr || 0), 0);
  const totalOrderVolumeInr = allOrders
    .filter(o => o.orderStatus !== "cancelled" && o.orderStatus !== "failed")
    .reduce((acc, o) => acc + (o.totalInr || 0), 0);
  const avgOrderValueInr =
    confirmedOrders.length > 0 ? Math.round(confirmedRevenueInr / confirmedOrders.length) : 0;

  // Quote pipeline metrics
  const openQuotes = allQuotes.filter(q => q.status === "submitted" || q.status === "reviewing");
  const quotedPipelineInr = allQuotes
    .filter(q => q.status === "quoted" && q.quotedAmountInr)
    .reduce((acc, q) => acc + (q.quotedAmountInr || 0), 0);

  // Inventory & Valuation metrics
  let publishedCount = 0;
  let draftCount = 0;
  let inStockCount = 0;
  let lowStockCount = 0;
  let backorderCount = 0;
  let outOfStockCount = 0;
  let quoteOnlyCount = 0;
  let totalStockUnits = 0;
  let catalogValuationInr = 0;
  let marginSamples = 0;
  let marginSumPct = 0;

  const processStatsMap = new Map<
    string,
    {
      process: string;
      label: string;
      count: number;
      inStockCount: number;
      backorderCount: number;
      totalUnits: number;
      valuationInr: number;
    }
  >();

  let seoScoreSum = 0;
  let withCustomSeoTitle = 0;
  let withCustomSeoDesc = 0;
  let withMerchantJsonLd = 0;
  let withOfferBlocks = 0;
  let withFaqs = 0;

  for (const p of allProducts) {
    if (p.published) publishedCount++;
    else draftCount++;

    const threshold = Math.max(
      1,
      p.lowStockThreshold || settings.inventory.globalLowStockThreshold
    );

    if (p.stockStatus === "in_stock" && p.stockQty > 0) {
      inStockCount++;
      if (p.stockQty <= threshold) lowStockCount++;
    } else if (p.stockStatus === "backorder") {
      backorderCount++;
    } else if (p.stockStatus === "quote_only") {
      quoteOnlyCount++;
    } else {
      outOfStockCount++;
    }

    const price = p.salePriceInr ?? p.regularPriceInr ?? 0;
    const qty = Math.max(0, p.stockQty || 0);
    totalStockUnits += qty;
    catalogValuationInr += price * Math.max(1, qty);

    if (p.costPriceInr && p.costPriceInr > 0 && price > p.costPriceInr) {
      marginSamples++;
      marginSumPct += ((price - p.costPriceInr) / price) * 100;
    }

    const procMeta = ALL_PROCESSES.find(pr => pr.slug === p.primaryProcess);
    const existing = processStatsMap.get(p.primaryProcess) ?? {
      process: p.primaryProcess,
      label: procMeta?.shortLabel ?? p.primaryProcess,
      count: 0,
      inStockCount: 0,
      backorderCount: 0,
      totalUnits: 0,
      valuationInr: 0,
    };
    existing.count++;
    if (p.stockStatus === "in_stock") existing.inStockCount++;
    if (p.stockStatus === "backorder") existing.backorderCount++;
    existing.totalUnits += qty;
    existing.valuationInr += price * Math.max(1, qty);
    processStatsMap.set(p.primaryProcess, existing);

    const seoAudit = scoreProductSeo(p);
    seoScoreSum += seoAudit.score;
    if (p.seoTitle && p.seoTitle.trim().length > 0) withCustomSeoTitle++;
    if (p.seoDescription && p.seoDescription.trim().length > 0) withCustomSeoDesc++;
    if (seoAudit.hasMerchantJsonLd) withMerchantJsonLd++;
    if (seoAudit.offerBlocksCount > 0) withOfferBlocks++;
    if (seoAudit.faqsCount > 0) withFaqs++;
  }

  // 14-day timeline for orders & quotes
  const days: Array<{ date: string; label: string; orders: number; revenueInr: number; quotes: number }> = [];
  const dayMap = new Map<string, { orders: number; revenueInr: number; quotes: number }>();
  const now = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    dayMap.set(key, { orders: 0, revenueInr: 0, quotes: 0 });
    days.push({ date: key, label, orders: 0, revenueInr: 0, quotes: 0 });
  }
  for (const o of allOrders) {
    const k = new Date(o.createdAt).toISOString().slice(0, 10);
    const bucket = dayMap.get(k);
    if (bucket) {
      bucket.orders++;
      if (o.orderStatus === "confirmed") bucket.revenueInr += o.totalInr || 0;
    }
  }
  for (const q of allQuotes) {
    const k = new Date(q.createdAt).toISOString().slice(0, 10);
    const bucket = dayMap.get(k);
    if (bucket) bucket.quotes++;
  }
  for (const row of days) {
    const b = dayMap.get(row.date);
    if (b) {
      row.orders = b.orders;
      row.revenueInr = b.revenueInr;
      row.quotes = b.quotes;
    }
  }

  const processBreakdown = Array.from(processStatsMap.values()).sort((a, b) => b.count - a.count);
  const stockHealth = [
    { key: "in_stock", label: "In Stock", count: inStockCount },
    { key: "low_stock", label: "Low Stock (≤ threshold)", count: lowStockCount },
    { key: "backorder", label: "Backorder", count: backorderCount },
    { key: "quote_only", label: "Quote Only", count: quoteOnlyCount },
    { key: "unavailable", label: "Unavailable / Out", count: outOfStockCount },
  ];

  // Low-stock preview list straight from live product rows (even before alert sync)
  const lowStockPreview = allProducts
    .filter(p => {
      const th = Math.max(1, p.lowStockThreshold || settings.inventory.globalLowStockThreshold);
      return p.published && (p.stockStatus === "backorder" || p.stockStatus === "unavailable" || p.stockQty <= th);
    })
    .sort((a, b) => a.stockQty - b.stockQty)
    .slice(0, 8)
    .map(p => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      primaryProcess: p.primaryProcess,
      stockQty: p.stockQty,
      lowStockThreshold: p.lowStockThreshold,
      stockStatus: p.stockStatus,
      priceInr: p.salePriceInr ?? p.regularPriceInr,
    }));

  return {
    kpis: {
      totalOrders: allOrders.length,
      confirmedOrders: confirmedOrders.length,
      pendingOrders: pendingOrders.length,
      unfulfilledOrders: unfulfilledOrders.length,
      confirmedRevenueInr,
      totalOrderVolumeInr,
      avgOrderValueInr,
      totalQuotes: allQuotes.length,
      openQuotes: openQuotes.length,
      quotedPipelineInr,
      totalProducts: allProducts.length,
      publishedProducts: publishedCount,
      draftProducts: draftCount,
      inStockCount,
      lowStockCount,
      backorderCount,
      outOfStockCount,
      quoteOnlyCount,
      totalStockUnits,
      catalogValuationInr,
      avgMarginPct: marginSamples > 0 ? Math.round((marginSumPct / marginSamples) * 10) / 10 : null,
      totalCustomers: allUsers.length,
      activeCoupons: allCoupons.filter(c => c.active).length,
      openStockAlerts: openAlerts.length,
    },
    seoHealth: {
      avgScore: allProducts.length > 0 ? Math.round(seoScoreSum / allProducts.length) : 0,
      withCustomSeoTitle,
      withCustomSeoDesc,
      withMerchantJsonLd,
      withOfferBlocks,
      withFaqs,
      totalProducts: allProducts.length,
    },
    processBreakdown,
    stockHealth,
    activityTimeline: days,
    lowStockPreview,
    recentOrders: allOrders.slice(0, 6),
    recentQuotes: allQuotes.slice(0, 6),
    recentAudit,
    recentLedger,
    searchAnalytics,
  };
}

// ============================================================================
// ADMIN PRODUCT / INVENTORY CRUD
// ============================================================================

export async function listAdminProducts(params: {
  q?: string;
  process?: string;
  stockStatus?: "all" | StockStatusValue | "low_stock";
  published?: "all" | "published" | "draft";
  sort?: "updated_desc" | "name_asc" | "stock_asc" | "price_desc" | "price_asc";
  page?: number;
  pageSize?: number;
}) {
  const db = await getDb();
  if (!db) return { items: [] as Product[], total: 0, page: 1, pageSize: 25 };

  const settings = await getStoreSettings();
  const all = await db.select().from(products);
  const qLower = (params.q || "").trim().toLowerCase();

  const filtered = all.filter(p => {
    if (qLower) {
      const hay = `${p.name} ${p.sku ?? ""} ${p.modelName ?? ""} ${p.categoryPath} ${p.wpId} ${p.warehouseLocation ?? ""} ${p.supplierName ?? ""}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    if (params.process && params.process !== "all" && p.primaryProcess !== params.process) {
      return false;
    }
    if (params.published === "published" && !p.published) return false;
    if (params.published === "draft" && p.published) return false;

    if (params.stockStatus && params.stockStatus !== "all") {
      if (params.stockStatus === "low_stock") {
        const th = Math.max(1, p.lowStockThreshold || settings.inventory.globalLowStockThreshold);
        if (!(p.stockStatus === "in_stock" && p.stockQty <= th)) return false;
      } else if (p.stockStatus !== params.stockStatus) {
        return false;
      }
    }
    return true;
  });

  const sortMode = params.sort ?? "updated_desc";
  filtered.sort((a, b) => {
    const priceA = a.salePriceInr ?? a.regularPriceInr ?? 0;
    const priceB = b.salePriceInr ?? b.regularPriceInr ?? 0;
    switch (sortMode) {
      case "name_asc":
        return a.name.localeCompare(b.name);
      case "stock_asc":
        return a.stockQty - b.stockQty;
      case "price_desc":
        return priceB - priceA;
      case "price_asc":
        return priceA - priceB;
      case "updated_desc":
      default:
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    }
  });

  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const page = Math.max(1, params.page ?? 1);
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total: filtered.length,
    page,
    pageSize,
  };
}

export async function getAdminProductById(id: number): Promise<Product | null> {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(products).where(eq(products.id, id)).limit(1);
  return rows[0] ?? null;
}

export interface ProductUpsertInput {
  name: string;
  slug?: string;
  sku?: string | null;
  modelName?: string | null;
  brand?: string;
  primaryProcess: string;
  categoryPath: string;
  subCategory?: string | null;
  driveType?: string | null;
  workingWidthMm?: number | null;
  maxThickness?: string | null;
  sheetSize?: string | null;
  weightKg?: string | null;
  lengthCm?: string | null;
  widthCm?: string | null;
  heightCm?: string | null;
  footprintMm?: string | null;
  powerSpec?: string | null;
  speedSpec?: string | null;
  shortDescription?: string | null;
  description?: string | null;
  regularPriceInr?: number | null;
  salePriceInr?: number | null;
  costPriceInr?: number | null;
  stockStatus: StockStatusValue;
  stockQty: number;
  lowStockThreshold?: number;
  reorderPoint?: number;
  backordersAllowed?: boolean;
  taxStatus?: string;
  warehouseLocation?: string | null;
  supplierName?: string | null;
  imagesJson?: string[];
  videoUrl?: string | null;
  specsJson?: ProductSpec[];
  keyFeaturesJson?: string[];
  faqsJson?: ProductFaq[];
  offerBlocksJson?: ProductOfferBlock[];
  whatsappNumber?: string | null;
  whatsappMessage?: string | null;
  liveDemoText?: string | null;
  liveDemoWhatsapp?: string | null;
  liveDemoMessage?: string | null;
  brandLogoUrl?: string | null;
  showroomText?: string | null;
  showroomUrl?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  merchantJsonLd?: string | null;
  gmcCondition?: string | null;
  searchKeywords?: string | null;
  published?: boolean;
  featured?: boolean;
}

function validateMerchantJsonLd(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw.trim());
    return JSON.stringify(parsed);
  } catch {
    throw new Error("Custom Merchant JSON-LD must be valid JSON.");
  }
}

export async function createAdminProduct(input: ProductUpsertInput, actor: AdminActor): Promise<Product> {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const validMerchantJson = validateMerchantJsonLd(input.merchantJsonLd);

  // Allocate a unique wpId above existing max
  const [maxRow] = await db
    .select({ maxWpId: sql<number>`COALESCE(MAX(${products.wpId}), 9000)` })
    .from(products);
  const nextWpId = Math.max(9001, Number(maxRow?.maxWpId ?? 9000) + 1);

  const baseSlug = slugifyProductName(input.slug?.trim() || input.name) || `machine-${nextWpId}`;
  const existingSlug = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.slug, baseSlug))
    .limit(1);
  const finalSlug = existingSlug[0] ? `${baseSlug}-${nextWpId}` : baseSlug;

  const topCat = input.categoryPath.split(">")[0]?.trim() || "Finishing Equipment";
  const inStock = deriveInStock(input.stockStatus, input.stockQty);

  const record: InsertProduct = {
    wpId: nextWpId,
    slug: finalSlug,
    sku: input.sku?.trim() || null,
    name: input.name.trim(),
    modelName: input.modelName?.trim() || null,
    brand: input.brand?.trim() || "Okoboji",
    primaryProcess: input.primaryProcess,
    categoryPath: input.categoryPath.trim(),
    categorySlug: slugifyProductName(topCat) || "finishing-equipment",
    subCategory: input.subCategory?.trim() || null,
    jobTags: [],
    driveType: input.driveType?.trim() || null,
    workingWidthMm: input.workingWidthMm ?? null,
    maxThickness: input.maxThickness?.trim() || null,
    sheetSize: input.sheetSize?.trim() || null,
    weightKg: input.weightKg?.trim() || null,
    lengthCm: input.lengthCm?.trim() || null,
    widthCm: input.widthCm?.trim() || null,
    heightCm: input.heightCm?.trim() || null,
    footprintMm: input.footprintMm?.trim() || null,
    powerSpec: input.powerSpec?.trim() || null,
    speedSpec: input.speedSpec?.trim() || null,
    shortDescription: input.shortDescription?.trim() || null,
    description: input.description?.trim() || null,
    specsJson: input.specsJson ?? [],
    keyFeaturesJson: input.keyFeaturesJson ?? [],
    faqsJson: input.faqsJson ?? [],
    offerBlocksJson: input.offerBlocksJson ?? [],
    regularPriceInr: input.regularPriceInr ?? null,
    salePriceInr: input.salePriceInr ?? null,
    costPriceInr: input.costPriceInr ?? null,
    inStock,
    stockStatus: input.stockStatus,
    stockQty: Math.max(0, Math.round(input.stockQty)),
    lowStockThreshold: Math.max(1, Math.round(input.lowStockThreshold ?? 2)),
    reorderPoint: Math.max(1, Math.round(input.reorderPoint ?? 3)),
    backordersAllowed: Boolean(input.backordersAllowed),
    taxStatus: input.taxStatus?.trim() || "taxable",
    warehouseLocation: input.warehouseLocation?.trim() || null,
    supplierName: input.supplierName?.trim() || null,
    imagesJson: input.imagesJson ?? [],
    videoUrl: input.videoUrl?.trim() || null,
    upsellSkusJson: [],
    crossSellSkusJson: [],
    whatsappNumber: input.whatsappNumber?.trim() || null,
    whatsappMessage: input.whatsappMessage?.trim() || null,
    liveDemoText: input.liveDemoText?.trim() || null,
    liveDemoWhatsapp: input.liveDemoWhatsapp?.trim() || null,
    liveDemoMessage: input.liveDemoMessage?.trim() || null,
    brandLogoUrl: input.brandLogoUrl?.trim() || null,
    showroomText: input.showroomText?.trim() || null,
    showroomUrl: input.showroomUrl?.trim() || null,
    seoTitle: input.seoTitle?.trim() || null,
    seoDescription: input.seoDescription?.trim() || null,
    merchantJsonLd: validMerchantJson,
    gmcCondition: input.gmcCondition?.trim() || "new",
    searchKeywords:
      input.searchKeywords?.trim() ||
      `${input.name} ${input.sku ?? ""} ${input.primaryProcess} ${input.categoryPath}`.toLowerCase(),
    published: input.published ?? true,
    featured: input.featured ?? false,
  };

  const [inserted] = await db.insert(products).values(record);
  const newId = Number(inserted.insertId);
  const [created] = await db.select().from(products).where(eq(products.id, newId)).limit(1);

  await db.insert(inventoryTransactions).values({
    productId: created.id,
    sku: created.sku,
    productName: created.name,
    changeType: "restock",
    quantityDelta: created.stockQty,
    previousQty: 0,
    newQty: created.stockQty,
    previousStatus: null,
    newStatus: created.stockStatus,
    reason: "Initial SKU creation in Admin Console",
    actorUserId: actor.id ?? null,
    actorName: actor.name ?? "Admin",
  });

  await reconcileProductStockAlert(created);

  await db.insert(adminActivityLogs).values({
    entityType: "product",
    entityId: String(created.id),
    action: "product.create",
    summary: `Created machine SKU: ${created.name}`,
    detailsJson: { sku: created.sku, priceInr: created.salePriceInr ?? created.regularPriceInr },
    actorUserId: actor.id ?? null,
    actorName: actor.name ?? "Admin",
  });

  return created;
}

export async function updateAdminProduct(
  id: number,
  input: Partial<ProductUpsertInput>,
  actor: AdminActor
): Promise<Product> {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const existing = await getAdminProductById(id);
  if (!existing) throw new Error(`Product ID ${id} not found.`);

  const nextStatus = input.stockStatus ?? existing.stockStatus;
  const nextQty = input.stockQty !== undefined ? Math.max(0, Math.round(input.stockQty)) : existing.stockQty;
  const nextInStock = deriveInStock(nextStatus, nextQty);

  const validMerchantJson =
    input.merchantJsonLd !== undefined
      ? validateMerchantJsonLd(input.merchantJsonLd)
      : existing.merchantJsonLd;

  const updatePatch: Partial<InsertProduct> = {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(input.sku !== undefined ? { sku: input.sku?.trim() || null } : {}),
    ...(input.modelName !== undefined ? { modelName: input.modelName?.trim() || null } : {}),
    ...(input.brand !== undefined ? { brand: input.brand.trim() || "Okoboji" } : {}),
    ...(input.primaryProcess !== undefined ? { primaryProcess: input.primaryProcess } : {}),
    ...(input.categoryPath !== undefined
      ? {
          categoryPath: input.categoryPath.trim(),
          categorySlug:
            slugifyProductName(input.categoryPath.split(">")[0]?.trim() || "finishing-equipment") ||
            "finishing-equipment",
        }
      : {}),
    ...(input.subCategory !== undefined ? { subCategory: input.subCategory?.trim() || null } : {}),
    ...(input.driveType !== undefined ? { driveType: input.driveType?.trim() || null } : {}),
    ...(input.workingWidthMm !== undefined ? { workingWidthMm: input.workingWidthMm } : {}),
    ...(input.maxThickness !== undefined ? { maxThickness: input.maxThickness?.trim() || null } : {}),
    ...(input.sheetSize !== undefined ? { sheetSize: input.sheetSize?.trim() || null } : {}),
    ...(input.weightKg !== undefined ? { weightKg: input.weightKg?.trim() || null } : {}),
    ...(input.lengthCm !== undefined ? { lengthCm: input.lengthCm?.trim() || null } : {}),
    ...(input.widthCm !== undefined ? { widthCm: input.widthCm?.trim() || null } : {}),
    ...(input.heightCm !== undefined ? { heightCm: input.heightCm?.trim() || null } : {}),
    ...(input.footprintMm !== undefined ? { footprintMm: input.footprintMm?.trim() || null } : {}),
    ...(input.powerSpec !== undefined ? { powerSpec: input.powerSpec?.trim() || null } : {}),
    ...(input.speedSpec !== undefined ? { speedSpec: input.speedSpec?.trim() || null } : {}),
    ...(input.shortDescription !== undefined
      ? { shortDescription: input.shortDescription?.trim() || null }
      : {}),
    ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
    ...(input.regularPriceInr !== undefined ? { regularPriceInr: input.regularPriceInr } : {}),
    ...(input.salePriceInr !== undefined ? { salePriceInr: input.salePriceInr } : {}),
    ...(input.costPriceInr !== undefined ? { costPriceInr: input.costPriceInr } : {}),
    stockStatus: nextStatus,
    stockQty: nextQty,
    inStock: nextInStock,
    ...(input.lowStockThreshold !== undefined
      ? { lowStockThreshold: Math.max(1, Math.round(input.lowStockThreshold)) }
      : {}),
    ...(input.reorderPoint !== undefined
      ? { reorderPoint: Math.max(1, Math.round(input.reorderPoint)) }
      : {}),
    ...(input.backordersAllowed !== undefined ? { backordersAllowed: input.backordersAllowed } : {}),
    ...(input.taxStatus !== undefined ? { taxStatus: input.taxStatus.trim() || "taxable" } : {}),
    ...(input.warehouseLocation !== undefined
      ? { warehouseLocation: input.warehouseLocation?.trim() || null }
      : {}),
    ...(input.supplierName !== undefined ? { supplierName: input.supplierName?.trim() || null } : {}),
    ...(input.imagesJson !== undefined ? { imagesJson: input.imagesJson } : {}),
    ...(input.videoUrl !== undefined ? { videoUrl: input.videoUrl?.trim() || null } : {}),
    ...(input.specsJson !== undefined ? { specsJson: input.specsJson } : {}),
    ...(input.keyFeaturesJson !== undefined ? { keyFeaturesJson: input.keyFeaturesJson } : {}),
    ...(input.faqsJson !== undefined ? { faqsJson: input.faqsJson } : {}),
    ...(input.offerBlocksJson !== undefined ? { offerBlocksJson: input.offerBlocksJson } : {}),
    ...(input.whatsappNumber !== undefined
      ? { whatsappNumber: input.whatsappNumber?.trim() || null }
      : {}),
    ...(input.whatsappMessage !== undefined
      ? { whatsappMessage: input.whatsappMessage?.trim() || null }
      : {}),
    ...(input.liveDemoText !== undefined ? { liveDemoText: input.liveDemoText?.trim() || null } : {}),
    ...(input.liveDemoWhatsapp !== undefined
      ? { liveDemoWhatsapp: input.liveDemoWhatsapp?.trim() || null }
      : {}),
    ...(input.liveDemoMessage !== undefined
      ? { liveDemoMessage: input.liveDemoMessage?.trim() || null }
      : {}),
    ...(input.brandLogoUrl !== undefined ? { brandLogoUrl: input.brandLogoUrl?.trim() || null } : {}),
    ...(input.showroomText !== undefined ? { showroomText: input.showroomText?.trim() || null } : {}),
    ...(input.showroomUrl !== undefined ? { showroomUrl: input.showroomUrl?.trim() || null } : {}),
    ...(input.seoTitle !== undefined ? { seoTitle: input.seoTitle?.trim() || null } : {}),
    ...(input.seoDescription !== undefined
      ? { seoDescription: input.seoDescription?.trim() || null }
      : {}),
    merchantJsonLd: validMerchantJson,
    ...(input.gmcCondition !== undefined ? { gmcCondition: input.gmcCondition?.trim() || "new" } : {}),
    ...(input.searchKeywords !== undefined
      ? { searchKeywords: input.searchKeywords?.trim() || null }
      : {}),
    ...(input.published !== undefined ? { published: input.published } : {}),
    ...(input.featured !== undefined ? { featured: input.featured } : {}),
  };

  if (input.slug && input.slug.trim() && input.slug.trim() !== existing.slug) {
    const cleanSlug = slugifyProductName(input.slug.trim());
    if (cleanSlug) {
      const collision = await db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.slug, cleanSlug))
        .limit(1);
      if (collision[0] && collision[0].id !== id) {
        throw new Error(`Slug "${cleanSlug}" is already used by another machine.`);
      }
      updatePatch.slug = cleanSlug;
    }
  }

  await db.update(products).set(updatePatch).where(eq(products.id, id));
  const [updated] = await db.select().from(products).where(eq(products.id, id)).limit(1);

  if (existing.stockQty !== updated.stockQty || existing.stockStatus !== updated.stockStatus) {
    await db.insert(inventoryTransactions).values({
      productId: updated.id,
      sku: updated.sku,
      productName: updated.name,
      changeType: "adjustment",
      quantityDelta: updated.stockQty - existing.stockQty,
      previousQty: existing.stockQty,
      newQty: updated.stockQty,
      previousStatus: existing.stockStatus,
      newStatus: updated.stockStatus,
      reason: "Updated via Product Metadata Editor",
      actorUserId: actor.id ?? null,
      actorName: actor.name ?? "Admin",
    });
  }

  await reconcileProductStockAlert(updated);

  await db.insert(adminActivityLogs).values({
    entityType: "product",
    entityId: String(updated.id),
    action: "product.update",
    summary: `Updated machine: ${updated.name}`,
    detailsJson: { changedFields: Object.keys(input) },
    actorUserId: actor.id ?? null,
    actorName: actor.name ?? "Admin",
  });

  return updated;
}

export async function deleteAdminProduct(id: number, actor: AdminActor) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const existing = await getAdminProductById(id);
  if (!existing) throw new Error("Product not found.");

  await db.delete(stockAlerts).where(eq(stockAlerts.productId, id));
  await db.delete(products).where(eq(products.id, id));

  await db.insert(adminActivityLogs).values({
    entityType: "product",
    entityId: String(id),
    action: "product.delete",
    summary: `Deleted machine SKU: ${existing.name} (${existing.sku ?? existing.wpId})`,
    actorUserId: actor.id ?? null,
    actorName: actor.name ?? "Admin",
  });

  return { deleted: true, id };
}

// ============================================================================
// ORDER MANAGEMENT SYSTEM (OMS)
// ============================================================================

export async function listAdminOrders(params: {
  q?: string;
  orderStatus?: "all" | "confirmed" | "pending_payment" | "cancelled" | "failed";
  fulfillmentStatus?:
    | "all"
    | "unfulfilled"
    | "processing"
    | "packed"
    | "shipped"
    | "delivered"
    | "cancelled";
}) {
  const db = await getDb();
  if (!db) return [];

  const all = await db.select().from(orders).orderBy(desc(orders.createdAt));
  const qLower = (params.q || "").trim().toLowerCase();

  const filtered = all.filter(o => {
    if (qLower) {
      const hay = `${o.orderNumber} ${o.customerName} ${o.customerEmail ?? ""} ${o.customerPhone ?? ""} ${o.companyName ?? ""} ${o.deliveryCity ?? ""} ${o.trackingNumber ?? ""}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    if (params.orderStatus && params.orderStatus !== "all" && o.orderStatus !== params.orderStatus) {
      return false;
    }
    if (
      params.fulfillmentStatus &&
      params.fulfillmentStatus !== "all" &&
      o.fulfillmentStatus !== params.fulfillmentStatus
    ) {
      return false;
    }
    return true;
  });

  if (filtered.length === 0) return [];

  const orderIds = filtered.map(o => o.id);
  const items = await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds));
  const events = await db
    .select()
    .from(orderEvents)
    .where(inArray(orderEvents.orderId, orderIds))
    .orderBy(desc(orderEvents.createdAt));

  const itemsByOrder = new Map<number, typeof items>();
  for (const it of items) {
    const arr = itemsByOrder.get(it.orderId) ?? [];
    arr.push(it);
    itemsByOrder.set(it.orderId, arr);
  }
  const eventsByOrder = new Map<number, typeof events>();
  for (const ev of events) {
    const arr = eventsByOrder.get(ev.orderId) ?? [];
    arr.push(ev);
    eventsByOrder.set(ev.orderId, arr);
  }

  return filtered.map(o => ({
    ...o,
    items: itemsByOrder.get(o.id) ?? [],
    events: eventsByOrder.get(o.id) ?? [],
  }));
}

export async function updateAdminOrder(params: {
  orderId: number;
  orderStatus?: "confirmed" | "pending_payment" | "cancelled" | "failed";
  fulfillmentStatus?:
    | "unfulfilled"
    | "processing"
    | "packed"
    | "shipped"
    | "delivered"
    | "cancelled";
  trackingNumber?: string | null;
  carrier?: string | null;
  adminNotes?: string | null;
  eventNote?: string;
  actor: AdminActor;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const [existing] = await db.select().from(orders).where(eq(orders.id, params.orderId)).limit(1);
  if (!existing) throw new Error("Order not found.");

  const nextOrderStatus = params.orderStatus ?? existing.orderStatus;
  let nextFulfillment = params.fulfillmentStatus ?? existing.fulfillmentStatus;
  if (nextOrderStatus === "cancelled") {
    nextFulfillment = "cancelled";
  }

  await db
    .update(orders)
    .set({
      orderStatus: nextOrderStatus,
      fulfillmentStatus: nextFulfillment,
      ...(params.trackingNumber !== undefined
        ? { trackingNumber: params.trackingNumber?.trim() || null }
        : {}),
      ...(params.carrier !== undefined ? { carrier: params.carrier?.trim() || null } : {}),
      ...(params.adminNotes !== undefined ? { adminNotes: params.adminNotes?.trim() || null } : {}),
    })
    .where(eq(orders.id, existing.id));

  // If transitioning into cancelled from a non-cancelled state, optionally restore inventory
  const settings = await getStoreSettings();
  if (
    existing.orderStatus !== "cancelled" &&
    nextOrderStatus === "cancelled" &&
    settings.inventory.autoRestoreStockOnCancel
  ) {
    const lines = await db.select().from(orderItems).where(eq(orderItems.orderId, existing.id));
    for (const line of lines) {
      await adjustProductStock({
        productId: line.productId,
        mode: "delta",
        quantity: line.quantity,
        changeType: "order_release",
        referenceId: existing.orderNumber,
        reason: `Stock restored on cancellation of ${existing.orderNumber}`,
        actor: params.actor,
      }).catch(() => undefined);
    }
  }

  const statusChanged =
    existing.orderStatus !== nextOrderStatus || existing.fulfillmentStatus !== nextFulfillment;
  await db.insert(orderEvents).values({
    orderId: existing.id,
    eventType: statusChanged ? "status_transition" : "order_updated",
    fromStatus: `${existing.orderStatus}/${existing.fulfillmentStatus}`,
    toStatus: `${nextOrderStatus}/${nextFulfillment}`,
    note:
      params.eventNote?.trim() ||
      (params.trackingNumber ? `Tracking updated: ${params.carrier || "Carrier"} #${params.trackingNumber}` : "Order updated by admin"),
    actorUserId: params.actor.id ?? null,
    actorName: params.actor.name ?? "Admin",
  });

  await db.insert(adminActivityLogs).values({
    entityType: "order",
    entityId: existing.orderNumber,
    action: "order.update",
    summary: `Updated order ${existing.orderNumber} (${nextOrderStatus} / ${nextFulfillment})`,
    detailsJson: {
      fromOrderStatus: existing.orderStatus,
      toOrderStatus: nextOrderStatus,
      fromFulfillment: existing.fulfillmentStatus,
      toFulfillment: nextFulfillment,
    },
    actorUserId: params.actor.id ?? null,
    actorName: params.actor.name ?? "Admin",
  });

  const [fresh] = await db.select().from(orders).where(eq(orders.id, existing.id)).limit(1);
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, existing.id));
  const events = await db
    .select()
    .from(orderEvents)
    .where(eq(orderEvents.orderId, existing.id))
    .orderBy(desc(orderEvents.createdAt));

  return { ...fresh!, items, events };
}

// ============================================================================
// B2B QUOTE & SOURCING PIPELINE
// ============================================================================

export async function listAdminQuotes(params: {
  q?: string;
  status?: "all" | "submitted" | "reviewing" | "quoted" | "closed";
  requestType?: "all" | "quote" | "sourcing" | "availability";
}) {
  const db = await getDb();
  if (!db) return [];

  const all = await db.select().from(quoteRequests).orderBy(desc(quoteRequests.createdAt));
  const qLower = (params.q || "").trim().toLowerCase();

  return all.filter(qr => {
    if (qLower) {
      const hay = `${qr.referenceNumber} ${qr.customerName} ${qr.customerPhone ?? ""} ${qr.customerEmail ?? ""} ${qr.companyName ?? ""} ${qr.deliveryLocation ?? ""}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    if (params.status && params.status !== "all" && qr.status !== params.status) return false;
    if (params.requestType && params.requestType !== "all" && qr.requestType !== params.requestType) {
      return false;
    }
    return true;
  });
}

export async function updateAdminQuote(params: {
  quoteId: number;
  status?: "submitted" | "reviewing" | "quoted" | "closed";
  quotedAmountInr?: number | null;
  adminNotes?: string | null;
  assignedTo?: string | null;
  actor: AdminActor;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const [existing] = await db
    .select()
    .from(quoteRequests)
    .where(eq(quoteRequests.id, params.quoteId))
    .limit(1);
  if (!existing) throw new Error("Quote request not found.");

  await db
    .update(quoteRequests)
    .set({
      ...(params.status !== undefined ? { status: params.status } : {}),
      ...(params.quotedAmountInr !== undefined ? { quotedAmountInr: params.quotedAmountInr } : {}),
      ...(params.adminNotes !== undefined ? { adminNotes: params.adminNotes?.trim() || null } : {}),
      ...(params.assignedTo !== undefined ? { assignedTo: params.assignedTo?.trim() || null } : {}),
    })
    .where(eq(quoteRequests.id, existing.id));

  await db.insert(adminActivityLogs).values({
    entityType: "quote",
    entityId: existing.referenceNumber,
    action: "quote.update",
    summary: `Updated quote ${existing.referenceNumber} -> ${params.status ?? existing.status}`,
    detailsJson: {
      quotedAmountInr: params.quotedAmountInr ?? existing.quotedAmountInr,
      assignedTo: params.assignedTo ?? existing.assignedTo,
    },
    actorUserId: params.actor.id ?? null,
    actorName: params.actor.name ?? "Admin",
  });

  const [fresh] = await db
    .select()
    .from(quoteRequests)
    .where(eq(quoteRequests.id, existing.id))
    .limit(1);
  return fresh!;
}

export async function convertQuoteToOrder(quoteId: number, actor: AdminActor) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const [quote] = await db
    .select()
    .from(quoteRequests)
    .where(eq(quoteRequests.id, quoteId))
    .limit(1);
  if (!quote) throw new Error("Quote request not found.");
  if (quote.convertedOrderId) {
    throw new Error(`Quote ${quote.referenceNumber} has already been converted to an order.`);
  }

  const itemsList = Array.isArray(quote.itemsJson) ? quote.itemsJson : [];
  if (itemsList.length === 0) {
    throw new Error("Quote contains no line items to convert.");
  }

  const productIds = itemsList
    .map(i => i.productId)
    .filter((id): id is number => typeof id === "number" && id > 0);
  const dbProds =
    productIds.length > 0
      ? await db.select().from(products).where(inArray(products.id, productIds))
      : [];
  const prodMap = new Map(dbProds.map(p => [p.id, p]));

  let computedSubtotal = 0;
  const lines = itemsList.map(item => {
    const p = item.productId ? prodMap.get(item.productId) : undefined;
    const unitPrice = p ? (resolveBuyAction(p).displayPrice ?? 0) : 0;
    const qty = Math.max(1, item.quantity || 1);
    const lineTotal = unitPrice * qty;
    computedSubtotal += lineTotal;
    return {
      productId: p?.id ?? 0,
      productName: item.productName,
      sku: item.sku ?? p?.sku ?? null,
      variantKey: "quoted",
      unitPriceInr: unitPrice,
      quantity: qty,
      lineTotalInr: lineTotal,
    };
  });

  const finalSubtotal =
    quote.quotedAmountInr && quote.quotedAmountInr > 0 ? quote.quotedAmountInr : computedSubtotal;
  const settings = await getStoreSettings();
  const taxInr = settings.commerce.applyGstAtCheckout
    ? Math.round((finalSubtotal * settings.commerce.gstPercent) / 100)
    : 0;
  const totalInr = finalSubtotal + taxInr;

  const orderNumber = `OKB-B2B-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 5)
    .toUpperCase()}`;

  const [inserted] = await db.insert(orders).values({
    orderNumber,
    idempotencyKey: `quote-convert-${quote.id}-${Date.now()}`,
    userId: quote.userId,
    customerName: quote.customerName,
    customerEmail: quote.customerEmail,
    customerPhone: quote.customerPhone,
    companyName: quote.companyName,
    deliveryCity: quote.deliveryLocation,
    subtotalInr: finalSubtotal,
    discountInr: 0,
    taxInr,
    totalInr,
    paymentStatus: "sandbox_pending",
    orderStatus: "pending_payment",
    fulfillmentStatus: "unfulfilled",
    isSandbox: true,
    notes: `Converted from B2B Quote ${quote.referenceNumber}. ${quote.jobDescription ?? ""}`.trim(),
    adminNotes: quote.adminNotes,
  });

  const newOrderId = Number(inserted.insertId);
  for (const line of lines) {
    await db.insert(orderItems).values({ orderId: newOrderId, ...line });
  }

  await db.insert(orderEvents).values({
    orderId: newOrderId,
    eventType: "created_from_quote",
    fromStatus: null,
    toStatus: "pending_payment/unfulfilled",
    note: `Converted from B2B quote ${quote.referenceNumber}`,
    actorUserId: actor.id ?? null,
    actorName: actor.name ?? "Admin",
  });

  await db
    .update(quoteRequests)
    .set({ status: "closed", convertedOrderId: newOrderId })
    .where(eq(quoteRequests.id, quote.id));

  await db.insert(adminActivityLogs).values({
    entityType: "quote",
    entityId: quote.referenceNumber,
    action: "quote.convert_to_order",
    summary: `Converted quote ${quote.referenceNumber} into order ${orderNumber}`,
    detailsJson: { orderId: newOrderId, orderNumber, totalInr },
    actorUserId: actor.id ?? null,
    actorName: actor.name ?? "Admin",
  });

  const [createdOrder] = await db.select().from(orders).where(eq(orders.id, newOrderId)).limit(1);
  return createdOrder!;
}

// ============================================================================
// COUPONS / PROMOTIONS ENGINE
// ============================================================================

export async function listCoupons(): Promise<Coupon[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(coupons).orderBy(desc(coupons.createdAt));
}

export async function createCoupon(
  input: {
    code: string;
    description?: string | null;
    discountType: "percentage" | "fixed_inr";
    discountValue: number;
    minOrderInr?: number;
    maxDiscountInr?: number | null;
    maxUses?: number | null;
    active?: boolean;
    expiresAt?: string | null;
  },
  actor: AdminActor
): Promise<Coupon> {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const normalizedCode = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (normalizedCode.length < 3) {
    throw new Error("Coupon code must be at least 3 alphanumeric characters.");
  }
  if (input.discountType === "percentage" && (input.discountValue < 1 || input.discountValue > 80)) {
    throw new Error("Percentage discount must be between 1% and 80%.");
  }
  if (input.discountType === "fixed_inr" && input.discountValue < 1) {
    throw new Error("Fixed INR discount must be positive.");
  }

  const [inserted] = await db.insert(coupons).values({
    code: normalizedCode,
    description: input.description?.trim() || null,
    discountType: input.discountType,
    discountValue: Math.round(input.discountValue),
    minOrderInr: Math.max(0, Math.round(input.minOrderInr ?? 0)),
    maxDiscountInr: input.maxDiscountInr ? Math.max(1, Math.round(input.maxDiscountInr)) : null,
    maxUses: input.maxUses ? Math.max(1, Math.round(input.maxUses)) : null,
    active: input.active ?? true,
    expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
  });

  const [created] = await db
    .select()
    .from(coupons)
    .where(eq(coupons.id, Number(inserted.insertId)))
    .limit(1);

  await db.insert(adminActivityLogs).values({
    entityType: "coupon",
    entityId: created.code,
    action: "coupon.create",
    summary: `Created coupon ${created.code} (${created.discountType === "percentage" ? `${created.discountValue}%` : `₹${created.discountValue}`})`,
    actorUserId: actor.id ?? null,
    actorName: actor.name ?? "Admin",
  });

  return created!;
}

export async function updateCoupon(
  id: number,
  patch: {
    description?: string | null;
    discountValue?: number;
    minOrderInr?: number;
    maxDiscountInr?: number | null;
    maxUses?: number | null;
    active?: boolean;
    expiresAt?: string | null;
  },
  actor: AdminActor
): Promise<Coupon> {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const [existing] = await db.select().from(coupons).where(eq(coupons.id, id)).limit(1);
  if (!existing) throw new Error("Coupon not found.");

  await db
    .update(coupons)
    .set({
      ...(patch.description !== undefined ? { description: patch.description?.trim() || null } : {}),
      ...(patch.discountValue !== undefined ? { discountValue: Math.round(patch.discountValue) } : {}),
      ...(patch.minOrderInr !== undefined ? { minOrderInr: Math.max(0, Math.round(patch.minOrderInr)) } : {}),
      ...(patch.maxDiscountInr !== undefined ? { maxDiscountInr: patch.maxDiscountInr } : {}),
      ...(patch.maxUses !== undefined ? { maxUses: patch.maxUses } : {}),
      ...(patch.active !== undefined ? { active: patch.active } : {}),
      ...(patch.expiresAt !== undefined
        ? { expiresAt: patch.expiresAt ? new Date(patch.expiresAt) : null }
        : {}),
    })
    .where(eq(coupons.id, id));

  const [updated] = await db.select().from(coupons).where(eq(coupons.id, id)).limit(1);
  await db.insert(adminActivityLogs).values({
    entityType: "coupon",
    entityId: updated.code,
    action: "coupon.update",
    summary: `Updated coupon ${updated.code} (${updated.active ? "active" : "paused"})`,
    actorUserId: actor.id ?? null,
    actorName: actor.name ?? "Admin",
  });

  return updated!;
}

export async function deleteCoupon(id: number, actor: AdminActor) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const [existing] = await db.select().from(coupons).where(eq(coupons.id, id)).limit(1);
  if (!existing) throw new Error("Coupon not found.");
  await db.delete(coupons).where(eq(coupons.id, id));
  await db.insert(adminActivityLogs).values({
    entityType: "coupon",
    entityId: existing.code,
    action: "coupon.delete",
    summary: `Deleted coupon ${existing.code}`,
    actorUserId: actor.id ?? null,
    actorName: actor.name ?? "Admin",
  });
  return { deleted: true, id };
}

export async function validateCouponForSubtotal(rawCode: string, subtotalInr: number) {
  const db = await getDb();
  if (!db) return { valid: false as const, message: "Service unavailable", discountInr: 0 };

  const settings = await getStoreSettings();
  if (!settings.commerce.allowCoupons) {
    return { valid: false as const, message: "Promotional codes are currently disabled.", discountInr: 0 };
  }

  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) {
    return { valid: false as const, message: "Please enter a coupon code.", discountInr: 0 };
  }

  const [coupon] = await db.select().from(coupons).where(eq(coupons.code, normalized)).limit(1);
  if (!coupon || !coupon.active) {
    return { valid: false as const, message: `Coupon "${normalized}" is not valid or inactive.`, discountInr: 0 };
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
    return { valid: false as const, message: `Coupon "${normalized}" has expired.`, discountInr: 0 };
  }
  if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) {
    return { valid: false as const, message: `Coupon "${normalized}" has reached its redemption limit.`, discountInr: 0 };
  }
  if (subtotalInr < coupon.minOrderInr) {
    return {
      valid: false as const,
      message: `Minimum order of ₹${coupon.minOrderInr.toLocaleString("en-IN")} required for "${normalized}".`,
      discountInr: 0,
    };
  }

  let discountInr =
    coupon.discountType === "percentage"
      ? Math.round((subtotalInr * coupon.discountValue) / 100)
      : coupon.discountValue;

  if (coupon.maxDiscountInr != null && discountInr > coupon.maxDiscountInr) {
    discountInr = coupon.maxDiscountInr;
  }
  discountInr = Math.min(subtotalInr, Math.max(0, discountInr));

  return {
    valid: true as const,
    code: coupon.code,
    couponId: coupon.id,
    description: coupon.description,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    discountInr,
    message: `Applied ${coupon.code}: saved ₹${discountInr.toLocaleString("en-IN")}`,
  };
}

// ============================================================================
// CUSTOMERS & CRM DIRECTORY
// ============================================================================

export async function listAdminCustomers(q?: string) {
  const db = await getDb();
  if (!db) return [];

  const [allUsers, allOrders, allQuotes] = await Promise.all([
    db.select().from(users).orderBy(desc(users.lastSignedIn)),
    db.select().from(orders),
    db.select().from(quoteRequests),
  ]);

  const orderStats = new Map<number, { count: number; totalSpendInr: number }>();
  for (const o of allOrders) {
    if (!o.userId) continue;
    const prev = orderStats.get(o.userId) ?? { count: 0, totalSpendInr: 0 };
    prev.count++;
    if (o.orderStatus === "confirmed") prev.totalSpendInr += o.totalInr || 0;
    orderStats.set(o.userId, prev);
  }

  const quoteStats = new Map<number, number>();
  for (const qr of allQuotes) {
    if (!qr.userId) continue;
    quoteStats.set(qr.userId, (quoteStats.get(qr.userId) ?? 0) + 1);
  }

  const qLower = (q || "").trim().toLowerCase();
  return allUsers
    .filter(u => {
      if (!qLower) return true;
      return `${u.name ?? ""} ${u.email ?? ""} ${u.role} ${u.loginMethod ?? ""}`
        .toLowerCase()
        .includes(qLower);
    })
    .map(u => {
      const os = orderStats.get(u.id) ?? { count: 0, totalSpendInr: 0 };
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        loginMethod: u.loginMethod,
        createdAt: u.createdAt,
        lastSignedIn: u.lastSignedIn,
        orderCount: os.count,
        totalSpendInr: os.totalSpendInr,
        quoteCount: quoteStats.get(u.id) ?? 0,
      };
    });
}

export async function updateCustomerRole(
  userId: number,
  role: "user" | "admin",
  actor: AdminActor
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const [target] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!target) throw new Error("User not found.");

  if (target.role === "admin" && role === "user") {
    const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
    if (admins.length <= 1) {
      throw new Error("Cannot demote the last remaining administrator account.");
    }
  }

  await db.update(users).set({ role }).where(eq(users.id, userId));

  await db.insert(adminActivityLogs).values({
    entityType: "user",
    entityId: String(userId),
    action: "user.role_change",
    summary: `Changed role of ${target.name ?? target.email ?? userId} to ${role}`,
    actorUserId: actor.id ?? null,
    actorName: actor.name ?? "Admin",
  });

  const [updated] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return updated!;
}

// ============================================================================
// SEO & GEO AUDIT CENTER + AUDIT LOGS
// ============================================================================

export async function getSeoAuditReport(params: {
  q?: string;
  onlyIssues?: boolean;
  page?: number;
  pageSize?: number;
}) {
  const db = await getDb();
  if (!db) return { items: [] as ProductSeoAuditRow[], total: 0, avgScore: 0 };

  const all = await db.select().from(products).orderBy(asc(products.name));
  const scored = all.map(scoreProductSeo);
  const avgScore =
    scored.length > 0
      ? Math.round(scored.reduce((s, r) => s + r.score, 0) / scored.length)
      : 0;

  const qLower = (params.q || "").trim().toLowerCase();
  const filtered = scored.filter(row => {
    if (params.onlyIssues && row.issues.length === 0) return false;
    if (qLower) {
      const hay = `${row.name} ${row.sku ?? ""} ${row.slug} ${row.primaryProcess}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => a.score - b.score);

  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const page = Math.max(1, params.page ?? 1);
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total: filtered.length,
    avgScore,
  };
}

export async function listAdminAuditLogs(params: { entityType?: string; limit?: number }) {
  const db = await getDb();
  if (!db) return [];
  const lim = Math.min(200, Math.max(1, params.limit ?? 60));
  if (params.entityType && params.entityType !== "all") {
    return db
      .select()
      .from(adminActivityLogs)
      .where(eq(adminActivityLogs.entityType, params.entityType))
      .orderBy(desc(adminActivityLogs.createdAt))
      .limit(lim);
  }
  return db
    .select()
    .from(adminActivityLogs)
    .orderBy(desc(adminActivityLogs.createdAt))
    .limit(lim);
}
