import { and, desc, eq, inArray } from "drizzle-orm";
import {
  adminActivityLogs,
  inventoryTransactions,
  products,
  stockAlerts,
  type InsertProduct,
  type Product,
} from "../drizzle/schema";
import {
  exportProductsToCsv,
  parseWordpressCsvToRecords,
} from "../scripts/import-wordpress-csv";
import { getDb } from "./db";
import { getStoreSettings } from "./settingsService";

export type AdminActor = {
  id?: number | null;
  name?: string | null;
};

export type StockStatusValue = "in_stock" | "backorder" | "quote_only" | "unavailable";

export function deriveInStock(status: StockStatusValue, qty: number): boolean {
  return status === "in_stock" && qty > 0;
}

/**
 * Reconcile open stock_alerts for a single product based on its current stockQty,
 * lowStockThreshold, and stockStatus. Deduplicates active alerts cleanly.
 */
export async function reconcileProductStockAlert(product: Product): Promise<void> {
  const db = await getDb();
  if (!db) return;

  const settings = await getStoreSettings();
  if (!settings.inventory.enableLowStockAlerts) return;

  const threshold = Math.max(
    1,
    product.lowStockThreshold || settings.inventory.globalLowStockThreshold
  );

  let desiredAlertType: "low_stock" | "out_of_stock" | "backorder" | null = null;
  if (product.published) {
    if (product.stockStatus === "backorder") {
      desiredAlertType = "backorder";
    } else if (product.stockStatus === "unavailable" || product.stockQty <= 0) {
      desiredAlertType = "out_of_stock";
    } else if (product.stockStatus === "in_stock" && product.stockQty <= threshold) {
      desiredAlertType = "low_stock";
    }
  }

  const existingAlerts = await db
    .select()
    .from(stockAlerts)
    .where(
      and(
        eq(stockAlerts.productId, product.id),
        inArray(stockAlerts.status, ["open", "acknowledged"])
      )
    );

  if (!desiredAlertType) {
    if (existingAlerts.length > 0) {
      await db
        .update(stockAlerts)
        .set({ status: "resolved", resolvedAt: new Date() })
        .where(
          inArray(
            stockAlerts.id,
            existingAlerts.map(a => a.id)
          )
        );
    }
    return;
  }

  const matching = existingAlerts.find(a => a.alertType === desiredAlertType);
  if (matching) {
    await db
      .update(stockAlerts)
      .set({
        currentQty: product.stockQty,
        thresholdQty: threshold,
        productName: product.name,
        sku: product.sku,
      })
      .where(eq(stockAlerts.id, matching.id));
  } else {
    if (existingAlerts.length > 0) {
      await db
        .update(stockAlerts)
        .set({ status: "resolved", resolvedAt: new Date() })
        .where(
          inArray(
            stockAlerts.id,
            existingAlerts.map(a => a.id)
          )
        );
    }
    await db.insert(stockAlerts).values({
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      alertType: desiredAlertType,
      status: "open",
      currentQty: product.stockQty,
      thresholdQty: threshold,
    });
  }
}

/**
 * Scan the entire catalog and ensure low-stock / out-of-stock / backorder alerts are synced.
 */
export async function syncAllStockAlerts(): Promise<{ scanned: number; openAlerts: number }> {
  const db = await getDb();
  if (!db) return { scanned: 0, openAlerts: 0 };

  const all = await db.select().from(products);
  for (const p of all) {
    await reconcileProductStockAlert(p);
  }

  const open = await db
    .select()
    .from(stockAlerts)
    .where(eq(stockAlerts.status, "open"));
  return { scanned: all.length, openAlerts: open.length };
}

/**
 * Atomic inventory stock adjustment with immutable ledger insert and alert reconciliation.
 */
export async function adjustProductStock(params: {
  productId: number;
  mode: "set" | "delta";
  quantity: number;
  stockStatus?: StockStatusValue;
  changeType:
    | "restock"
    | "adjustment"
    | "order_deduction"
    | "order_release"
    | "csv_import"
    | "status_change";
  reason?: string;
  referenceId?: string;
  actor: AdminActor;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const settings = await getStoreSettings();

  const updated = await db.transaction(async tx => {
    const [existing] = await tx
      .select()
      .from(products)
      .where(eq(products.id, params.productId))
      .limit(1);

    if (!existing) {
      throw new Error(`Product ID ${params.productId} not found.`);
    }

    const prevQty = existing.stockQty;
    const rawNewQty =
      params.mode === "set" ? Math.round(params.quantity) : prevQty + Math.round(params.quantity);
    const newQty = Math.max(0, Math.min(100_000, rawNewQty));
    const delta = newQty - prevQty;

    let newStatus: StockStatusValue = params.stockStatus ?? existing.stockStatus;
    if (!params.stockStatus) {
      if (newQty === 0 && existing.stockStatus === "in_stock" && settings.inventory.autoMarkOutOfStockAtZero) {
        newStatus = existing.backordersAllowed ? "backorder" : "unavailable";
      } else if (newQty > 0 && existing.stockStatus === "unavailable") {
        newStatus = "in_stock";
      }
    }

    const newInStock = deriveInStock(newStatus, newQty);

    await tx
      .update(products)
      .set({
        stockQty: newQty,
        stockStatus: newStatus,
        inStock: newInStock,
      })
      .where(eq(products.id, existing.id));

    await tx.insert(inventoryTransactions).values({
      productId: existing.id,
      sku: existing.sku,
      productName: existing.name,
      changeType: params.changeType,
      quantityDelta: delta,
      previousQty: prevQty,
      newQty,
      previousStatus: existing.stockStatus,
      newStatus,
      referenceId: params.referenceId ?? null,
      reason: params.reason?.trim() || null,
      actorUserId: params.actor.id ?? null,
      actorName: params.actor.name ?? "System",
    });

    const [fresh] = await tx
      .select()
      .from(products)
      .where(eq(products.id, existing.id))
      .limit(1);

    return fresh!;
  });

  await reconcileProductStockAlert(updated);

  if (params.changeType !== "order_deduction" && params.changeType !== "order_release") {
    await db.insert(adminActivityLogs).values({
      entityType: "product",
      entityId: String(updated.id),
      action: `inventory.${params.changeType}`,
      summary: `Adjusted stock for ${updated.name} -> ${updated.stockQty} (${updated.stockStatus})`,
      detailsJson: {
        sku: updated.sku,
        newQty: updated.stockQty,
        newStatus: updated.stockStatus,
        reason: params.reason ?? null,
      },
      actorUserId: params.actor.id ?? null,
      actorName: params.actor.name ?? "Admin",
    });
  }

  return updated;
}

export async function bulkUpdateInventory(params: {
  productIds: number[];
  action:
    | "set_status"
    | "publish"
    | "unpublish"
    | "adjust_qty"
    | "adjust_price_percent"
    | "set_low_stock_threshold";
  stockStatus?: StockStatusValue;
  quantityDelta?: number;
  pricePercentDelta?: number;
  lowStockThreshold?: number;
  reason?: string;
  actor: AdminActor;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  if (!params.productIds.length) return { updatedCount: 0 };

  const targetProducts = await db
    .select()
    .from(products)
    .where(inArray(products.id, params.productIds));

  let updatedCount = 0;

  for (const p of targetProducts) {
    if (params.action === "set_status" && params.stockStatus) {
      await adjustProductStock({
        productId: p.id,
        mode: "set",
        quantity: p.stockQty,
        stockStatus: params.stockStatus,
        changeType: "status_change",
        reason: params.reason || `Bulk status change to ${params.stockStatus}`,
        actor: params.actor,
      });
      updatedCount++;
    } else if (params.action === "adjust_qty" && typeof params.quantityDelta === "number") {
      await adjustProductStock({
        productId: p.id,
        mode: "delta",
        quantity: params.quantityDelta,
        changeType: params.quantityDelta >= 0 ? "restock" : "adjustment",
        reason: params.reason || `Bulk quantity adjustment (${params.quantityDelta >= 0 ? "+" : ""}${params.quantityDelta})`,
        actor: params.actor,
      });
      updatedCount++;
    } else if (params.action === "publish" || params.action === "unpublish") {
      const pub = params.action === "publish";
      await db.update(products).set({ published: pub }).where(eq(products.id, p.id));
      await reconcileProductStockAlert({ ...p, published: pub });
      updatedCount++;
    } else if (
      params.action === "adjust_price_percent" &&
      typeof params.pricePercentDelta === "number"
    ) {
      const factor = 1 + params.pricePercentDelta / 100;
      const nextReg = p.regularPriceInr ? Math.max(1, Math.round(p.regularPriceInr * factor)) : null;
      const nextSale = p.salePriceInr ? Math.max(1, Math.round(p.salePriceInr * factor)) : null;
      await db
        .update(products)
        .set({ regularPriceInr: nextReg, salePriceInr: nextSale })
        .where(eq(products.id, p.id));
      updatedCount++;
    } else if (
      params.action === "set_low_stock_threshold" &&
      typeof params.lowStockThreshold === "number"
    ) {
      const nextThreshold = Math.max(1, Math.round(params.lowStockThreshold));
      await db
        .update(products)
        .set({ lowStockThreshold: nextThreshold })
        .where(eq(products.id, p.id));
      await reconcileProductStockAlert({ ...p, lowStockThreshold: nextThreshold });
      updatedCount++;
    }
  }

  await db.insert(adminActivityLogs).values({
    entityType: "inventory",
    entityId: "bulk",
    action: `inventory.bulk_${params.action}`,
    summary: `Bulk ${params.action} applied to ${updatedCount} machines`,
    detailsJson: {
      count: updatedCount,
      stockStatus: params.stockStatus,
      quantityDelta: params.quantityDelta,
      pricePercentDelta: params.pricePercentDelta,
    },
    actorUserId: params.actor.id ?? null,
    actorName: params.actor.name ?? "Admin",
  });

  return { updatedCount };
}

export async function previewCsvImport(csvContent: string) {
  const db = await getDb();
  const parsed = parseWordpressCsvToRecords(csvContent);
  const existingWpIds = new Set<number>();
  if (db) {
    const rows = await db.select({ wpId: products.wpId }).from(products);
    for (const r of rows) existingWpIds.add(r.wpId);
  }

  let newCount = 0;
  let updateCount = 0;
  for (const r of parsed) {
    if (existingWpIds.has(r.wpId)) updateCount++;
    else newCount++;
  }

  return {
    totalRows: parsed.length,
    newCount,
    updateCount,
    sample: parsed.slice(0, 8).map(r => ({
      wpId: r.wpId,
      sku: r.sku,
      name: r.name,
      primaryProcess: r.primaryProcess,
      priceInr: r.salePriceInr ?? r.regularPriceInr,
      stockStatus: r.stockStatus,
      stockQty: r.stockQty,
      hasOfferBlocks: (r.offerBlocksJson?.length ?? 0) > 0,
      hasMerchantJsonLd: Boolean(r.merchantJsonLd),
      mode: existingWpIds.has(r.wpId) ? "update" : "create",
    })),
  };
}

export async function commitCsvImport(csvContent: string, actor: AdminActor) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const records = parseWordpressCsvToRecords(csvContent);
  if (records.length === 0) {
    throw new Error("No valid product rows found in CSV (requires numeric ID column).");
  }

  const existingRows = await db.select().from(products);
  const existingByWpId = new Map(existingRows.map(p => [p.wpId, p]));

  let created = 0;
  let updated = 0;

  for (const record of records) {
    const prev = existingByWpId.get(record.wpId);
    if (prev) {
      await db
        .update(products)
        .set({
          slug: record.slug,
          sku: record.sku,
          name: record.name,
          modelName: record.modelName,
          brand: record.brand,
          primaryProcess: record.primaryProcess,
          categoryPath: record.categoryPath,
          categorySlug: record.categorySlug,
          subCategory: record.subCategory,
          jobTags: record.jobTags,
          driveType: record.driveType,
          workingWidthMm: record.workingWidthMm,
          maxThickness: record.maxThickness,
          sheetSize: record.sheetSize,
          weightKg: record.weightKg,
          lengthCm: record.lengthCm,
          widthCm: record.widthCm,
          heightCm: record.heightCm,
          footprintMm: record.footprintMm,
          powerSpec: record.powerSpec,
          speedSpec: record.speedSpec,
          shortDescription: record.shortDescription,
          description: record.description,
          specsJson: record.specsJson,
          keyFeaturesJson: record.keyFeaturesJson,
          faqsJson: record.faqsJson,
          offerBlocksJson: record.offerBlocksJson,
          regularPriceInr: record.regularPriceInr,
          salePriceInr: record.salePriceInr,
          inStock: record.inStock,
          stockStatus: record.stockStatus,
          stockQty: record.stockQty,
          lowStockThreshold: record.lowStockThreshold,
          backordersAllowed: record.backordersAllowed,
          taxStatus: record.taxStatus,
          imagesJson: record.imagesJson,
          videoUrl: record.videoUrl,
          upsellSkusJson: record.upsellSkusJson,
          crossSellSkusJson: record.crossSellSkusJson,
          whatsappNumber: record.whatsappNumber,
          whatsappMessage: record.whatsappMessage,
          liveDemoText: record.liveDemoText,
          liveDemoWhatsapp: record.liveDemoWhatsapp,
          liveDemoMessage: record.liveDemoMessage,
          brandLogoUrl: record.brandLogoUrl,
          showroomText: record.showroomText,
          showroomUrl: record.showroomUrl,
          seoTitle: record.seoTitle,
          seoDescription: record.seoDescription,
          merchantJsonLd: record.merchantJsonLd,
          gmcCondition: record.gmcCondition,
          searchKeywords: record.searchKeywords,
          published: record.published,
        })
        .where(eq(products.id, prev.id));

      if (prev.stockQty !== (record.stockQty ?? 1) || prev.stockStatus !== record.stockStatus) {
        await db.insert(inventoryTransactions).values({
          productId: prev.id,
          sku: record.sku ?? prev.sku,
          productName: record.name,
          changeType: "csv_import",
          quantityDelta: (record.stockQty ?? 1) - prev.stockQty,
          previousQty: prev.stockQty,
          newQty: record.stockQty ?? 1,
          previousStatus: prev.stockStatus,
          newStatus: record.stockStatus ?? prev.stockStatus,
          reason: "WooCommerce CSV import sync",
          actorUserId: actor.id ?? null,
          actorName: actor.name ?? "Admin",
        });
      }
      updated++;
    } else {
      await db.insert(products).values(record as InsertProduct);
      created++;
    }
  }

  await db.insert(adminActivityLogs).values({
    entityType: "inventory",
    entityId: "csv_import",
    action: "inventory.csv_import",
    summary: `Imported CSV catalog: ${created} created, ${updated} updated`,
    detailsJson: { total: records.length, created, updated },
    actorUserId: actor.id ?? null,
    actorName: actor.name ?? "Admin",
  });

  return { total: records.length, created, updated };
}

export async function generateInventoryCsvExport(): Promise<string> {
  const db = await getDb();
  if (!db) return "";
  const rows = await db.select().from(products).orderBy(desc(products.featured), products.id);
  return exportProductsToCsv(rows);
}

export async function getInventoryLedger(params: { productId?: number; limit?: number }) {
  const db = await getDb();
  if (!db) return [];
  const lim = Math.min(200, Math.max(1, params.limit ?? 50));
  if (params.productId) {
    return db
      .select()
      .from(inventoryTransactions)
      .where(eq(inventoryTransactions.productId, params.productId))
      .orderBy(desc(inventoryTransactions.createdAt))
      .limit(lim);
  }
  return db
    .select()
    .from(inventoryTransactions)
    .orderBy(desc(inventoryTransactions.createdAt))
    .limit(lim);
}

export async function listStockAlerts(statusFilter?: "all" | "open" | "acknowledged" | "resolved") {
  const db = await getDb();
  if (!db) return [];
  if (statusFilter && statusFilter !== "all") {
    return db
      .select()
      .from(stockAlerts)
      .where(eq(stockAlerts.status, statusFilter))
      .orderBy(desc(stockAlerts.updatedAt))
      .limit(200);
  }
  return db.select().from(stockAlerts).orderBy(desc(stockAlerts.updatedAt)).limit(200);
}

export async function updateStockAlertStatus(
  alertId: number,
  status: "acknowledged" | "resolved" | "open",
  actor: AdminActor
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db
    .update(stockAlerts)
    .set({
      status,
      acknowledgedBy: status === "acknowledged" ? (actor.name ?? "Admin") : undefined,
      resolvedAt: status === "resolved" ? new Date() : null,
    })
    .where(eq(stockAlerts.id, alertId));
  const [updated] = await db.select().from(stockAlerts).where(eq(stockAlerts.id, alertId)).limit(1);
  return updated ?? null;
}
