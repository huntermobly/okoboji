import { and, asc, desc, eq, gte, inArray, lte, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import {
  cartItems,
  coupons,
  InsertUser,
  orderEvents,
  orderItems,
  orders,
  Product,
  products,
  quoteDraftItems,
  QuoteRequestItemEntry,
  quoteRequests,
  savedItems,
  users,
  userSyncState,
} from "../drizzle/schema";
import { expandSearchTerms, PRIMARY_FOUR_PROCESSES, resolveBuyAction } from "../shared/catalog";
import { ENV } from "./_core/env";
import { scoreTextMatch } from "./searchEngine";
import { getStoreSettings } from "./settingsService";
import { adjustProductStock } from "./inventoryService";
import { validateCouponForSubtotal } from "./adminDb";

const IDLE_TIMEOUT_MS = 240_000;
const CONNECTION_LOST_CODES = new Set(["PROTOCOL_CONNECTION_LOST", "ECONNRESET", "EPIPE"]);

function isConnectionLost(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && CONNECTION_LOST_CODES.has(code);
}

function isReadStatement(query: unknown): boolean {
  const sqlText = typeof query === "string" ? query : (query as { sql?: unknown } | null)?.sql;
  return typeof sqlText === "string" && /^\s*(select|show)\b/i.test(sqlText);
}

function createDb(uri: string) {
  const pool = mysql.createPool({
    uri,
    connectionLimit: 10,
    maxIdle: 5,
    idleTimeout: IDLE_TIMEOUT_MS,
  });

  for (const method of ["query", "execute"] as const) {
    const run = pool[method].bind(pool) as (...args: unknown[]) => Promise<unknown>;
    const runWithRetry = async (...args: unknown[]) => {
      try {
        return await run(...args);
      } catch (error) {
        if (!isReadStatement(args[0]) || !isConnectionLost(error)) throw error;
        return run(...args);
      }
    };
    Object.assign(pool, { [method]: runWithRetry });
  }

  return drizzle(pool);
}

let _db: ReturnType<typeof createDb> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = createDb(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod"] as const;

  for (const field of textFields) {
    const value = user[field];
    if (value === undefined) continue;
    const normalized = value ?? null;
    values[field] = normalized;
    updateSet[field] = normalized;
  }

  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();

  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

// ============================================================================
// CATALOG QUERIES
// ============================================================================

export interface CatalogFilterInput {
  q?: string;
  process?: string;
  category?: string;
  job?: string;
  driveType?: string;
  minWidthMm?: number;
  maxWidthMm?: number;
  minPriceInr?: number;
  maxPriceInr?: number;
  availability?: "all" | "in_stock" | "backorder" | "quote_only";
  sort?: "featured" | "price_asc" | "price_desc" | "width_desc" | "name_asc";
  page?: number;
  pageSize?: number;
}

export async function getAllPublishedProducts(): Promise<Product[]> {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(products)
    .where(eq(products.published, true))
    .orderBy(desc(products.featured), asc(products.name));
}

export async function getHomepageData() {
  const db = await getDb();
  if (!db) {
    return {
      heroMachine: null,
      categoryPanels: [],
      curatedMachines: [],
      processCounts: {} as Record<string, number>,
      totalProducts: 0,
    };
  }

  const all = await getAllPublishedProducts();
  const byWpId = new Map(all.map(p => [p.wpId, p]));

  const processCounts: Record<string, number> = {};
  for (const p of all) {
    processCounts[p.primaryProcess] = (processCounts[p.primaryProcess] ?? 0) + 1;
  }

  const heroMachine = byWpId.get(2740) ?? all.find(p => p.primaryProcess === "cutting") ?? null;

  const categoryPanels = PRIMARY_FOUR_PROCESSES.map(def => {
    const featured =
      (def.featuredWpId ? byWpId.get(def.featuredWpId) : undefined) ??
      all.find(p => p.primaryProcess === def.slug && (p.imagesJson?.length ?? 0) > 0) ??
      null;
    return {
      slug: def.slug,
      label: def.label,
      shortLabel: def.shortLabel,
      description: def.description,
      count: processCounts[def.slug] ?? 0,
      featuredProduct: featured,
      featuredLocalPng: def.featuredLocalPng ?? featured?.imagesJson?.[0] ?? null,
    };
  });

  // Curated machines across all 4 core processes + specialty finishing (8 total)
  const curatedIds = [2731, 2786, 2739, 2747, 2796, 2896, 2746, 2734];
  const curatedMachines = curatedIds
    .map(id => byWpId.get(id))
    .filter((p): p is Product => Boolean(p));

  return {
    heroMachine,
    categoryPanels,
    curatedMachines,
    processCounts,
    totalProducts: all.length,
  };
}

export async function queryCatalog(input: CatalogFilterInput) {
  const db = await getDb();
  if (!db) {
    return {
      items: [] as Product[],
      total: 0,
      page: 1,
      pageSize: 24,
      facets: {
        processes: [] as Array<{ value: string; count: number }>,
        driveTypes: [] as Array<{ value: string; count: number }>,
        availability: [] as Array<{ value: string; count: number }>,
        widthRange: { min: 0, max: 0 },
        priceRange: { min: 0, max: 0 },
      },
    };
  }

  const all = await getAllPublishedProducts();
  const expandedTerms = input.q ? expandSearchTerms(input.q) : [];

  const matchesSearch = (p: Product): number => {
    if (!input.q || !input.q.trim()) return 1;
    return scoreTextMatch(input.q, expandedTerms, {
      primary: p.name,
      sku: p.sku,
      model: p.modelName,
      body: `${p.categoryPath} ${p.driveType ?? ""} ${p.sheetSize ?? ""} ${p.workingWidthMm ? `${p.workingWidthMm}mm` : ""} ${p.searchKeywords ?? ""} ${p.shortDescription ?? ""}`,
    });
  };

  // Base set matching search + process/category/job for computing accurate facets
  const scoredBase = all
    .map(p => ({ p, score: matchesSearch(p) }))
    .filter(x => x.score > 0);

  const scopeFiltered = scoredBase.filter(({ p }) => {
    if (input.process && input.process !== "all" && p.primaryProcess !== input.process) {
      return false;
    }
    if (input.category && input.category !== "all" && p.categorySlug !== input.category) {
      return false;
    }
    if (input.job && input.job !== "all") {
      const tags = Array.isArray(p.jobTags) ? p.jobTags : [];
      if (!tags.includes(input.job)) return false;
    }
    return true;
  });

  // Compute data-backed facets from the current category/search scope
  const processMap = new Map<string, number>();
  for (const { p } of scoredBase) {
    processMap.set(p.primaryProcess, (processMap.get(p.primaryProcess) ?? 0) + 1);
  }

  const driveMap = new Map<string, number>();
  const availMap = new Map<string, number>();
  let minWidth = Number.POSITIVE_INFINITY;
  let maxWidth = 0;
  let minPrice = Number.POSITIVE_INFINITY;
  let maxPrice = 0;

  for (const { p } of scopeFiltered) {
    if (p.driveType) driveMap.set(p.driveType, (driveMap.get(p.driveType) ?? 0) + 1);
    availMap.set(p.stockStatus, (availMap.get(p.stockStatus) ?? 0) + 1);
    if (p.workingWidthMm && p.workingWidthMm > 0) {
      minWidth = Math.min(minWidth, p.workingWidthMm);
      maxWidth = Math.max(maxWidth, p.workingWidthMm);
    }
    const price = p.salePriceInr ?? p.regularPriceInr;
    if (price && price > 0) {
      minPrice = Math.min(minPrice, price);
      maxPrice = Math.max(maxPrice, price);
    }
  }

  // Apply remaining attribute filters
  const filtered = scopeFiltered.filter(({ p }) => {
    if (input.driveType && input.driveType !== "all" && p.driveType !== input.driveType) {
      return false;
    }
    if (input.availability && input.availability !== "all" && p.stockStatus !== input.availability) {
      return false;
    }
    if (typeof input.minWidthMm === "number" && input.minWidthMm > 0) {
      if (!p.workingWidthMm || p.workingWidthMm < input.minWidthMm) return false;
    }
    if (typeof input.maxWidthMm === "number" && input.maxWidthMm > 0) {
      if (!p.workingWidthMm || p.workingWidthMm > input.maxWidthMm) return false;
    }
    const price = p.salePriceInr ?? p.regularPriceInr ?? 0;
    if (typeof input.minPriceInr === "number" && input.minPriceInr > 0) {
      if (price < input.minPriceInr) return false;
    }
    if (typeof input.maxPriceInr === "number" && input.maxPriceInr > 0) {
      if (price > input.maxPriceInr) return false;
    }
    return true;
  });

  // Sort
  const sortMode = input.sort ?? "featured";
  filtered.sort((a, b) => {
    if (input.q && input.q.trim() && a.score !== b.score) {
      return b.score - a.score;
    }
    const priceA = a.p.salePriceInr ?? a.p.regularPriceInr ?? 0;
    const priceB = b.p.salePriceInr ?? b.p.regularPriceInr ?? 0;
    switch (sortMode) {
      case "price_asc":
        return priceA - priceB;
      case "price_desc":
        return priceB - priceA;
      case "width_desc":
        return (b.p.workingWidthMm ?? 0) - (a.p.workingWidthMm ?? 0);
      case "name_asc":
        return a.p.name.localeCompare(b.p.name);
      case "featured":
      default:
        if (a.p.featured !== b.p.featured) return a.p.featured ? -1 : 1;
        if (a.p.inStock !== b.p.inStock) return a.p.inStock ? -1 : 1;
        return a.p.name.localeCompare(b.p.name);
    }
  });

  const pageSize = Math.min(48, Math.max(1, input.pageSize ?? 24));
  const page = Math.max(1, input.page ?? 1);
  const start = (page - 1) * pageSize;
  const paged = filtered.slice(start, start + pageSize).map(x => x.p);

  return {
    items: paged,
    total: filtered.length,
    page,
    pageSize,
    facets: {
      processes: Array.from(processMap.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count),
      driveTypes: Array.from(driveMap.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count),
      availability: Array.from(availMap.entries()).map(([value, count]) => ({
        value,
        count,
      })),
      widthRange: {
        min: Number.isFinite(minWidth) ? minWidth : 0,
        max: maxWidth,
      },
      priceRange: {
        min: Number.isFinite(minPrice) ? minPrice : 0,
        max: maxPrice,
      },
    },
  };
}

export async function searchSuggestions(q: string, limit = 6) {
  if (!q.trim()) return [];
  const res = await queryCatalog({ q, page: 1, pageSize: limit });
  return res.items.map(p => ({
    id: p.id,
    wpId: p.wpId,
    slug: p.slug,
    name: p.name,
    sku: p.sku,
    modelName: p.modelName,
    primaryProcess: p.primaryProcess,
    categoryPath: p.categoryPath,
    thumbnail: p.imagesJson?.[0] ?? null,
    priceInr: p.salePriceInr ?? p.regularPriceInr,
    stockStatus: p.stockStatus,
  }));
}

export async function getProductBySlug(slug: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.published, true)))
    .limit(1);
  const product = rows[0];
  if (!product) return null;

  // Resolve upsells / related machines in the same process
  const relatedSkus = [
    ...(product.upsellSkusJson ?? []),
    ...(product.crossSellSkusJson ?? []),
  ].slice(0, 8);

  let related: Product[] = [];
  if (relatedSkus.length > 0) {
    related = await db
      .select()
      .from(products)
      .where(
        and(
          eq(products.published, true),
          inArray(products.sku, relatedSkus)
        )
      )
      .limit(4);
  }

  if (related.length < 4) {
    const fallback = await db
      .select()
      .from(products)
      .where(
        and(
          eq(products.published, true),
          eq(products.primaryProcess, product.primaryProcess)
        )
      )
      .limit(8);
    for (const f of fallback) {
      if (f.id !== product.id && !related.some(r => r.id === f.id)) {
        related.push(f);
      }
      if (related.length >= 4) break;
    }
  }

  return { product, related };
}

export async function getProductsByIds(ids: number[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(products)
    .where(and(inArray(products.id, ids), eq(products.published, true)));
}

// ============================================================================
// SYNC STATE & REVISION MANAGEMENT
// ============================================================================

async function ensureUserSyncRow(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const existing = await db
    .select()
    .from(userSyncState)
    .where(eq(userSyncState.userId, userId))
    .limit(1);
  if (existing[0]) return existing[0];
  await db
    .insert(userSyncState)
    .values({ userId, savedRevision: 1, cartRevision: 1, quoteDraftRevision: 1 })
    .onDuplicateKeyUpdate({ set: { userId } });
  const created = await db
    .select()
    .from(userSyncState)
    .where(eq(userSyncState.userId, userId))
    .limit(1);
  return created[0]!;
}

// ============================================================================
// SAVED MACHINES (CROSS-DEVICE SYNC)
// ============================================================================

export async function getUserSavedItems(userId: number) {
  const db = await getDb();
  if (!db) return { revision: 1, items: [] as Array<{ id: number; productId: number; variantKey: string; product: Product }> };
  const sync = await ensureUserSyncRow(userId);
  const rows = await db
    .select({
      id: savedItems.id,
      productId: savedItems.productId,
      variantKey: savedItems.variantKey,
      product: products,
    })
    .from(savedItems)
    .innerJoin(products, eq(savedItems.productId, products.id))
    .where(and(eq(savedItems.userId, userId), eq(products.published, true)))
    .orderBy(desc(savedItems.createdAt));

  return { revision: sync.savedRevision, items: rows };
}

export async function toggleUserSavedItem(
  userId: number,
  productId: number,
  variantKey = "standard",
  expectedRevision?: number
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const sync = await ensureUserSyncRow(userId);
  const targetRev = expectedRevision ?? sync.savedRevision;

  const txResult = await db.transaction(async tx => {
    const [cas] = await tx
      .update(userSyncState)
      .set({ savedRevision: sql`${userSyncState.savedRevision} + 1` })
      .where(
        and(
          eq(userSyncState.userId, userId),
          expectedRevision !== undefined
            ? eq(userSyncState.savedRevision, targetRev)
            : sql`1 = 1`
        )
      );

    if (expectedRevision !== undefined && Number(cas.affectedRows ?? 0) === 0) {
      return { conflict: true as const, saved: false };
    }

    const existing = await tx
      .select()
      .from(savedItems)
      .where(
        and(
          eq(savedItems.userId, userId),
          eq(savedItems.productId, productId),
          eq(savedItems.variantKey, variantKey)
        )
      )
      .limit(1);

    let saved: boolean;
    if (existing[0]) {
      await tx.delete(savedItems).where(eq(savedItems.id, existing[0].id));
      saved = false;
    } else {
      await tx
        .insert(savedItems)
        .values({ userId, productId, variantKey })
        .onDuplicateKeyUpdate({ set: { updatedAt: new Date() } });
      saved = true;
    }

    return { conflict: false as const, saved };
  });

  if (txResult.conflict) {
    const latest = await getUserSavedItems(userId);
    return { conflict: true as const, ...latest };
  }

  const latest = await getUserSavedItems(userId);
  return { conflict: false as const, saved: txResult.saved, ...latest };
}

export async function mergeGuestSavedItems(
  userId: number,
  entries: Array<{ productId: number; variantKey?: string }>
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const sync = await ensureUserSyncRow(userId);
  let changed = false;

  for (const entry of entries) {
    const variantKey = entry.variantKey || "standard";
    const prod = await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.id, entry.productId), eq(products.published, true)))
      .limit(1);
    if (!prod[0]) continue;
    await db
      .insert(savedItems)
      .values({ userId, productId: entry.productId, variantKey })
      .onDuplicateKeyUpdate({ set: { updatedAt: new Date() } });
    changed = true;
  }

  if (changed) {
    await db
      .update(userSyncState)
      .set({ savedRevision: sync.savedRevision + 1 })
      .where(eq(userSyncState.userId, userId));
  }

  return getUserSavedItems(userId);
}

// ============================================================================
// CART (CROSS-DEVICE SYNC + SERVER VALIDATION)
// ============================================================================

export async function getUserCart(userId: number) {
  const db = await getDb();
  if (!db) return { revision: 1, items: [] as Array<{ id: number; productId: number; variantKey: string; quantity: number; product: Product }> };
  const sync = await ensureUserSyncRow(userId);
  const rows = await db
    .select({
      id: cartItems.id,
      productId: cartItems.productId,
      variantKey: cartItems.variantKey,
      quantity: cartItems.quantity,
      product: products,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .where(and(eq(cartItems.userId, userId), eq(products.published, true)))
    .orderBy(asc(cartItems.createdAt));

  return { revision: sync.cartRevision, items: rows };
}

export async function setUserCartItem(
  userId: number,
  productId: number,
  quantity: number,
  variantKey = "standard",
  expectedRevision?: number
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const sync = await ensureUserSyncRow(userId);

  const prodRows = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), eq(products.published, true)))
    .limit(1);
  const prod = prodRows[0];
  if (!prod) {
    throw new Error("Product not found or unpublished.");
  }

  if (quantity > 0) {
    const action = resolveBuyAction(prod);
    if (!action.canPurchase) {
      throw new Error(
        `"${prod.name}" is currently ${prod.stockStatus.replace("_", " ")} and cannot be added to cart. Please request a quote or ask about availability.`
      );
    }
  }

  const targetRev = expectedRevision ?? sync.cartRevision;
  const conflicted = await db.transaction(async tx => {
    const [cas] = await tx
      .update(userSyncState)
      .set({ cartRevision: sql`${userSyncState.cartRevision} + 1` })
      .where(
        and(
          eq(userSyncState.userId, userId),
          expectedRevision !== undefined ? eq(userSyncState.cartRevision, targetRev) : sql`1 = 1`
        )
      );
    if (expectedRevision !== undefined && Number(cas.affectedRows ?? 0) === 0) {
      return true;
    }

    if (quantity <= 0) {
      await tx
        .delete(cartItems)
        .where(
          and(
            eq(cartItems.userId, userId),
            eq(cartItems.productId, productId),
            eq(cartItems.variantKey, variantKey)
          )
        );
    } else {
      const clampedQty = Math.min(20, Math.max(1, Math.round(quantity)));
      await tx
        .insert(cartItems)
        .values({ userId, productId, variantKey, quantity: clampedQty })
        .onDuplicateKeyUpdate({ set: { quantity: clampedQty, updatedAt: new Date() } });
    }
    return false;
  });

  if (conflicted) {
    const latest = await getUserCart(userId);
    return { conflict: true as const, ...latest };
  }

  const latest = await getUserCart(userId);
  return { conflict: false as const, ...latest };
}

export async function clearUserCart(userId: number) {
  const db = await getDb();
  if (!db) return;
  const sync = await ensureUserSyncRow(userId);
  await db.delete(cartItems).where(eq(cartItems.userId, userId));
  await db
    .update(userSyncState)
    .set({ cartRevision: sync.cartRevision + 1 })
    .where(eq(userSyncState.userId, userId));
}

// ============================================================================
// SANDBOX ORDERS (IDEMPOTENT + SERVER REVALIDATION)
// ============================================================================

export async function createSandboxOrder(params: {
  idempotencyKey: string;
  userId?: number | null;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  companyName?: string;
  deliveryCity?: string;
  deliveryAddress?: string;
  notes?: string;
  couponCode?: string;
  simulatedOutcome: "sandbox_confirmed" | "sandbox_pending" | "sandbox_cancelled" | "sandbox_failed";
  items: Array<{ productId: number; variantKey?: string; quantity: number }>;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  // Idempotency check: never create duplicate orders on retry
  const existing = await db
    .select()
    .from(orders)
    .where(eq(orders.idempotencyKey, params.idempotencyKey))
    .limit(1);
  if (existing[0]) {
    const rec = existing[0];
    if (rec.userId != null) {
      if (params.userId !== rec.userId) {
        throw new Error("This checkout key belongs to another account. Please refresh and submit again.");
      }
    } else {
      const sameEmail =
        Boolean(rec.customerEmail) &&
        rec.customerEmail?.toLowerCase() === params.customerEmail?.trim().toLowerCase();
      const samePhone =
        Boolean(rec.customerPhone) && rec.customerPhone === params.customerPhone?.trim();
      if (!sameEmail && !samePhone) {
        throw new Error("Checkout request key conflict. Please reload and submit a new order.");
      }
    }
    const existingItems = await db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, rec.id));
    return { order: rec, items: existingItems, deduplicated: true };
  }

  if (!params.items.length) {
    throw new Error("Order must contain at least one purchasable machine.");
  }

  const productIds = Array.from(new Set(params.items.map(i => i.productId)));
  const dbProducts = await db
    .select()
    .from(products)
    .where(and(inArray(products.id, productIds), eq(products.published, true)));
  const prodMap = new Map(dbProducts.map(p => [p.id, p]));

  let subtotalInr = 0;
  const validatedLines: Array<{
    productId: number;
    productName: string;
    sku: string | null;
    variantKey: string;
    unitPriceInr: number;
    quantity: number;
    lineTotalInr: number;
  }> = [];

  for (const item of params.items) {
    const prod = prodMap.get(item.productId);
    if (!prod) {
      throw new Error(`Invalid machine selection (ID ${item.productId}).`);
    }
    const buy = resolveBuyAction(prod);
    if (!buy.canPurchase || !buy.displayPrice) {
      throw new Error(
        `"${prod.name}" is unavailable for direct checkout (${prod.stockStatus}). Remove it or move it to your quote list.`
      );
    }
    const qty = Math.max(1, Math.min(20, Math.round(item.quantity)));
    const lineTotal = buy.displayPrice * qty;
    subtotalInr += lineTotal;
    validatedLines.push({
      productId: prod.id,
      productName: prod.name,
      sku: prod.sku,
      variantKey: item.variantKey || "standard",
      unitPriceInr: buy.displayPrice,
      quantity: qty,
      lineTotalInr: lineTotal,
    });
  }

  // Note: Tax/shipping terms are only added when supplied by commerce config; keep itemized total transparent (GST shown as calculated on invoice if unconfigured = 0 here)
  const settings = await getStoreSettings();
  let discountInr = 0;
  let appliedCouponCode: string | null = null;
  let appliedCouponId: number | null = null;

  if (params.couponCode && params.couponCode.trim()) {
    const validation = await validateCouponForSubtotal(params.couponCode, subtotalInr);
    if (!validation.valid) {
      throw new Error(validation.message);
    }
    discountInr = validation.discountInr;
    appliedCouponCode = validation.code;
    appliedCouponId = validation.couponId;
  }

  const taxableBase = Math.max(0, subtotalInr - discountInr);
  const taxInr = settings.commerce.applyGstAtCheckout
    ? Math.round((taxableBase * settings.commerce.gstPercent) / 100)
    : 0;
  const totalInr = taxableBase + taxInr;

  const orderStatusMap = {
    sandbox_confirmed: "confirmed",
    sandbox_pending: "pending_payment",
    sandbox_cancelled: "cancelled",
    sandbox_failed: "failed",
  } as const;

  const orderNumber = `OKB-ORD-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;

  const [inserted] = await db.insert(orders).values({
    orderNumber,
    idempotencyKey: params.idempotencyKey,
    userId: params.userId ?? null,
    customerName: params.customerName.trim(),
    customerEmail: params.customerEmail?.trim() || null,
    customerPhone: params.customerPhone?.trim() || null,
    companyName: params.companyName?.trim() || null,
    deliveryCity: params.deliveryCity?.trim() || null,
    deliveryAddress: params.deliveryAddress?.trim() || null,
    subtotalInr,
    discountInr,
    couponCode: appliedCouponCode,
    taxInr,
    totalInr,
    paymentStatus: params.simulatedOutcome,
    orderStatus: orderStatusMap[params.simulatedOutcome],
    fulfillmentStatus: params.simulatedOutcome === "sandbox_cancelled" ? "cancelled" : "unfulfilled",
    isSandbox: true,
    notes: params.notes?.trim() || null,
  });

  const orderId = Number(inserted.insertId);
  for (const line of validatedLines) {
    await db.insert(orderItems).values({ orderId, ...line });
  }

  await db.insert(orderEvents).values({
    orderId,
    eventType: "order_created",
    fromStatus: null,
    toStatus: `${orderStatusMap[params.simulatedOutcome]}/${params.simulatedOutcome === "sandbox_cancelled" ? "cancelled" : "unfulfilled"}`,
    note: appliedCouponCode
      ? `Order placed with coupon ${appliedCouponCode} (-₹${discountInr.toLocaleString("en-IN")})`
      : "Order placed via storefront checkout",
    actorUserId: params.userId ?? null,
    actorName: params.customerName.trim(),
  });

  if (appliedCouponId && params.simulatedOutcome === "sandbox_confirmed") {
    await db
      .update(coupons)
      .set({ usedCount: sql`${coupons.usedCount} + 1` })
      .where(eq(coupons.id, appliedCouponId));
  }

  if (settings.inventory.autoDeductStockOnOrder && params.simulatedOutcome === "sandbox_confirmed") {
    for (const line of validatedLines) {
      await adjustProductStock({
        productId: line.productId,
        mode: "delta",
        quantity: -line.quantity,
        changeType: "order_deduction",
        referenceId: orderNumber,
        reason: `Auto-deducted for order ${orderNumber}`,
        actor: { id: params.userId ?? null, name: params.customerName.trim() },
      }).catch(() => undefined);
    }
  }

  if (params.userId && params.simulatedOutcome === "sandbox_confirmed") {
    await clearUserCart(params.userId);
  }

  const createdOrder = (
    await db.select().from(orders).where(eq(orders.id, orderId)).limit(1)
  )[0]!;
  const createdItems = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));

  return { order: createdOrder, items: createdItems, deduplicated: false };
}

export async function getUserOrders(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const userOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt));

  if (userOrders.length === 0) return [];
  const orderIds = userOrders.map(o => o.id);
  const allItems = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds));

  const byOrder = new Map<number, typeof allItems>();
  for (const it of allItems) {
    const arr = byOrder.get(it.orderId) ?? [];
    arr.push(it);
    byOrder.set(it.orderId, arr);
  }

  return userOrders.map(o => ({
    ...o,
    items: byOrder.get(o.id) ?? [],
  }));
}

// ============================================================================
// QUOTE DRAFTS & QUOTE / SOURCING REQUESTS (SEPARATE FROM CART)
// ============================================================================

export async function getUserQuoteDraft(userId: number) {
  const db = await getDb();
  if (!db) return { revision: 1, items: [] as Array<{ id: number; productId: number | null; customModelName: string | null; quantity: number; notes: string | null; product: Product | null }> };
  const sync = await ensureUserSyncRow(userId);
  const rows = await db
    .select()
    .from(quoteDraftItems)
    .where(eq(quoteDraftItems.userId, userId))
    .orderBy(asc(quoteDraftItems.createdAt));

  const prodIds = rows.map(r => r.productId).filter((id): id is number => id != null);
  const prodList = prodIds.length > 0 ? await getProductsByIds(prodIds) : [];
  const prodMap = new Map(prodList.map(p => [p.id, p]));

  return {
    revision: sync.quoteDraftRevision,
    items: rows.map(r => ({
      id: r.id,
      productId: r.productId,
      customModelName: r.customModelName,
      quantity: r.quantity,
      notes: r.notes,
      product: r.productId ? (prodMap.get(r.productId) ?? null) : null,
    })),
  };
}

export async function upsertUserQuoteDraftItem(params: {
  userId: number;
  draftItemId?: number | null;
  productId?: number | null;
  customModelName?: string | null;
  quantity: number;
  notes?: string | null;
  expectedRevision?: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const sync = await ensureUserSyncRow(params.userId);
  const targetRev = params.expectedRevision ?? sync.quoteDraftRevision;

  const conflicted = await db.transaction(async tx => {
    const [cas] = await tx
      .update(userSyncState)
      .set({ quoteDraftRevision: sql`${userSyncState.quoteDraftRevision} + 1` })
      .where(
        and(
          eq(userSyncState.userId, params.userId),
          params.expectedRevision !== undefined
            ? eq(userSyncState.quoteDraftRevision, targetRev)
            : sql`1 = 1`
        )
      );
    if (params.expectedRevision !== undefined && Number(cas.affectedRows ?? 0) === 0) {
      return true;
    }

    if (params.draftItemId) {
      if (params.quantity <= 0) {
        await tx
          .delete(quoteDraftItems)
          .where(
            and(
              eq(quoteDraftItems.id, params.draftItemId),
              eq(quoteDraftItems.userId, params.userId)
            )
          );
      } else {
        await tx
          .update(quoteDraftItems)
          .set({ quantity: Math.min(50, Math.max(1, params.quantity)) })
          .where(
            and(
              eq(quoteDraftItems.id, params.draftItemId),
              eq(quoteDraftItems.userId, params.userId)
            )
          );
      }
    } else if (params.productId) {
      const existing = await tx
        .select()
        .from(quoteDraftItems)
        .where(
          and(
            eq(quoteDraftItems.userId, params.userId),
            eq(quoteDraftItems.productId, params.productId)
          )
        )
        .limit(1);

      if (params.quantity <= 0) {
        if (existing[0]) {
          await tx.delete(quoteDraftItems).where(eq(quoteDraftItems.id, existing[0].id));
        }
      } else if (existing[0]) {
        await tx
          .update(quoteDraftItems)
          .set({
            quantity: Math.min(50, Math.max(1, params.quantity)),
            notes: params.notes ?? existing[0].notes,
          })
          .where(eq(quoteDraftItems.id, existing[0].id));
      } else {
        await tx.insert(quoteDraftItems).values({
          userId: params.userId,
          productId: params.productId,
          customModelName: params.customModelName ?? null,
          quantity: Math.min(50, Math.max(1, params.quantity)),
          notes: params.notes ?? null,
        });
      }
    } else if (params.customModelName && params.quantity > 0) {
      await tx.insert(quoteDraftItems).values({
        userId: params.userId,
        productId: null,
        customModelName: params.customModelName.trim(),
        quantity: Math.min(50, Math.max(1, params.quantity)),
        notes: params.notes ?? null,
      });
    }
    return false;
  });

  if (conflicted) {
    const latest = await getUserQuoteDraft(params.userId);
    return { conflict: true as const, ...latest };
  }

  const latest = await getUserQuoteDraft(params.userId);
  return { conflict: false as const, ...latest };
}

export async function removeUserQuoteDraftItem(userId: number, draftItemId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const sync = await ensureUserSyncRow(userId);
  await db
    .delete(quoteDraftItems)
    .where(and(eq(quoteDraftItems.id, draftItemId), eq(quoteDraftItems.userId, userId)));
  await db
    .update(userSyncState)
    .set({ quoteDraftRevision: sync.quoteDraftRevision + 1 })
    .where(eq(userSyncState.userId, userId));
  return getUserQuoteDraft(userId);
}

export async function submitQuoteRequest(params: {
  idempotencyKey: string;
  userId?: number | null;
  requestType: "quote" | "sourcing" | "availability";
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  companyName?: string;
  deliveryLocation?: string;
  workingWidthReq?: string;
  jobDescription?: string;
  photoConsentGranted: boolean;
  photoSummary?: string;
  items: QuoteRequestItemEntry[];
}) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  if (!params.customerPhone?.trim() && !params.customerEmail?.trim()) {
    throw new Error("Please provide at least one contact method (phone number or email).");
  }
  if (!params.items.length) {
    throw new Error("Please include at least one machine or model in your request.");
  }

  // Idempotency guarantee: never duplicate quote requests on retry
  const existing = await db
    .select()
    .from(quoteRequests)
    .where(eq(quoteRequests.idempotencyKey, params.idempotencyKey))
    .limit(1);
  if (existing[0]) {
    const rec = existing[0];
    if (rec.userId != null) {
      if (params.userId !== rec.userId) {
        throw new Error("This quote key belongs to another account. Please refresh and submit again.");
      }
    } else {
      const sameEmail =
        Boolean(rec.customerEmail) &&
        rec.customerEmail?.toLowerCase() === params.customerEmail?.trim().toLowerCase();
      const samePhone =
        Boolean(rec.customerPhone) && rec.customerPhone === params.customerPhone?.trim();
      if (!sameEmail && !samePhone) {
        throw new Error("Quote request key conflict. Please reload and submit a fresh request.");
      }
    }
    return { quote: rec, deduplicated: true };
  }

  const referenceNumber = `OKB-QT-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;

  const [inserted] = await db.insert(quoteRequests).values({
    referenceNumber,
    idempotencyKey: params.idempotencyKey,
    userId: params.userId ?? null,
    requestType: params.requestType,
    status: "submitted",
    customerName: params.customerName.trim(),
    customerPhone: params.customerPhone?.trim() || null,
    customerEmail: params.customerEmail?.trim() || null,
    companyName: params.companyName?.trim() || null,
    deliveryLocation: params.deliveryLocation?.trim() || null,
    workingWidthReq: params.workingWidthReq?.trim() || null,
    jobDescription: params.jobDescription?.trim() || null,
    photoConsentGranted: Boolean(params.photoConsentGranted),
    photoSummary: params.photoConsentGranted ? (params.photoSummary?.trim() || null) : null,
    itemsJson: params.items,
  });

  if (params.userId) {
    await db.delete(quoteDraftItems).where(eq(quoteDraftItems.userId, params.userId));
    const sync = await ensureUserSyncRow(params.userId);
    await db
      .update(userSyncState)
      .set({ quoteDraftRevision: sync.quoteDraftRevision + 1 })
      .where(eq(userSyncState.userId, params.userId));
  }

  const saved = (
    await db
      .select()
      .from(quoteRequests)
      .where(eq(quoteRequests.id, Number(inserted.insertId)))
      .limit(1)
  )[0]!;

  return { quote: saved, deduplicated: false };
}

export async function getUserQuoteRequests(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(quoteRequests)
    .where(eq(quoteRequests.userId, userId))
    .orderBy(desc(quoteRequests.createdAt));
}
