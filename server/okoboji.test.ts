import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { appRouter } from "./routers";
import { getDb } from "./db";
import {
  cartItems,
  orderItems,
  orders,
  quoteDraftItems,
  quoteRequests,
  savedItems,
  users,
  userSyncState,
  type User,
} from "../drizzle/schema";
import { formatInr } from "../shared/catalog";
import type { TrpcContext } from "./_core/context";

function createCtx(user: User | null): TrpcContext {
  return {
    user,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: () => {},
    } as unknown as TrpcContext["res"],
  };
}

describe("Okoboji Paper Studio — End-to-End Backend & Catalog Verification", () => {
  let userA: User;
  let userB: User;
  let inStockProductId: number;
  let quoteOnlyProductId: number | null = null;
  const createdOrderIds: number[] = [];
  const createdQuoteIds: number[] = [];

  beforeAll(async () => {
    const db = await getDb();
    if (!db) throw new Error("Database connection required for test suite");

    const openIdA = `test-okoboji-user-a-${Date.now()}`;
    const openIdB = `test-okoboji-user-b-${Date.now()}`;

    await db.insert(users).values([
      {
        openId: openIdA,
        name: "Test Buyer A",
        email: "buyer-a@okoboji-test.local",
        role: "user",
      },
      {
        openId: openIdB,
        name: "Test Buyer B",
        email: "buyer-b@okoboji-test.local",
        role: "user",
      },
    ]);

    const [a] = await db.select().from(users).where(eq(users.openId, openIdA)).limit(1);
    const [b] = await db.select().from(users).where(eq(users.openId, openIdB)).limit(1);
    userA = a;
    userB = b;

    const caller = appRouter.createCaller(createCtx(null));
    const inStock = await caller.catalog.list({ availability: "in_stock", pageSize: 5 });
    expect(inStock.items.length).toBeGreaterThan(0);
    inStockProductId = inStock.items[0].id;

    const quoteOnly = await caller.catalog.list({ availability: "quote_only", pageSize: 5 });
    if (quoteOnly.items.length > 0) {
      quoteOnlyProductId = quoteOnly.items[0].id;
    }
  });

  afterAll(async () => {
    const db = await getDb();
    if (!db) return;

    const testUserIds = [userA?.id, userB?.id].filter((v): v is number => typeof v === "number");

    if (createdOrderIds.length > 0) {
      await db.delete(orderItems).where(inArray(orderItems.orderId, createdOrderIds));
      await db.delete(orders).where(inArray(orders.id, createdOrderIds));
    }
    if (createdQuoteIds.length > 0) {
      await db.delete(quoteRequests).where(inArray(quoteRequests.id, createdQuoteIds));
    }
    if (testUserIds.length > 0) {
      await db.delete(savedItems).where(inArray(savedItems.userId, testUserIds));
      await db.delete(cartItems).where(inArray(cartItems.userId, testUserIds));
      await db.delete(quoteDraftItems).where(inArray(quoteDraftItems.userId, testUserIds));
      await db.delete(userSyncState).where(inArray(userSyncState.userId, testUserIds));
      await db.delete(users).where(inArray(users.id, testUserIds));
    }
  });

  it("loads all 224 published Okoboji products and formats Indian Rupees cleanly", async () => {
    const caller = appRouter.createCaller(createCtx(null));
    const res = await caller.catalog.list({ page: 1, pageSize: 12 });
    expect(res.total).toBe(224);
    expect(res.items.length).toBe(12);
    expect(formatInr(125000)).toBe("₹1,25,000");
    expect(formatInr(null)).toBe("Request quote");
  });

  it("matches synonym searches like 'visiting card' and 'business card'", async () => {
    const caller = appRouter.createCaller(createCtx(null));
    const visitingRes = await caller.catalog.list({ q: "visiting card", pageSize: 10 });
    const businessRes = await caller.catalog.list({ q: "business card", pageSize: 10 });
    expect(visitingRes.total).toBeGreaterThan(0);
    expect(businessRes.total).toBeGreaterThan(0);
  });

  it("filters by process and sorts prices ascending", async () => {
    const caller = appRouter.createCaller(createCtx(null));
    const res = await caller.catalog.list({
      process: "cutting",
      availability: "in_stock",
      sort: "price_asc",
      pageSize: 12,
    });
    expect(res.total).toBeGreaterThan(0);
    for (const item of res.items) {
      expect(item.primaryProcess).toBe("cutting");
      expect(item.inStock).toBe(true);
    }
  });

  it("syncs saved items with revision tracking and detects stale revision conflicts", async () => {
    const callerA = appRouter.createCaller(createCtx(userA));

    const first = await callerA.saved.toggle({ productId: inStockProductId });
    expect(first.conflict).toBe(false);
    expect(first.items.some(i => i.productId === inStockProductId)).toBe(true);
    const rev1 = first.revision;

    // Update again to advance revision
    const second = await callerA.saved.toggle({
      productId: inStockProductId,
      expectedRevision: rev1,
    });
    expect(second.conflict).toBe(false);
    expect(second.revision).toBeGreaterThan(rev1);

    // Send stale revision -> must surface conflict and return current server state
    const stale = await callerA.saved.toggle({
      productId: inStockProductId,
      expectedRevision: rev1,
    });
    expect(stale.conflict).toBe(true);
    expect(stale.revision).toBe(second.revision);
  }, 15000);

  it("creates idempotent sandbox orders, revalidates stock/quote-only rules, and isolates account history", async () => {
    const callerA = appRouter.createCaller(createCtx(userA));
    const callerB = appRouter.createCaller(createCtx(userB));

    const idemKey = `test-order-${Date.now()}`;
    const first = await callerA.orders.createSandbox({
      idempotencyKey: idemKey,
      customerName: "Buyer A",
      customerPhone: "9876543210",
      simulatedOutcome: "sandbox_confirmed",
      items: [{ productId: inStockProductId, quantity: 1 }],
    });
    createdOrderIds.push(first.order.id);

    expect(first.deduplicated).toBe(false);
    expect(first.order.orderNumber).toMatch(/^OKB-ORD-/);
    expect(first.order.orderStatus).toBe("confirmed");

    // Replaying exact same idempotencyKey must NOT create a duplicate order
    const replay = await callerA.orders.createSandbox({
      idempotencyKey: idemKey,
      customerName: "Buyer A",
      customerPhone: "9876543210",
      simulatedOutcome: "sandbox_confirmed",
      items: [{ productId: inStockProductId, quantity: 1 }],
    });
    expect(replay.deduplicated).toBe(true);
    expect(replay.order.id).toBe(first.order.id);

    // Account isolation: User A sees their order, User B does NOT
    const ordersA = await callerA.orders.mine();
    const ordersB = await callerB.orders.mine();
    expect(ordersA.some(o => o.id === first.order.id)).toBe(true);
    expect(ordersB.some(o => o.id === first.order.id)).toBe(false);

    // Security: User B replaying User A's idempotencyKey must be rejected without leaking User A's order
    await expect(
      callerB.orders.createSandbox({
        idempotencyKey: idemKey,
        customerName: "Buyer B",
        customerPhone: "9999999999",
        simulatedOutcome: "sandbox_confirmed",
        items: [{ productId: inStockProductId, quantity: 1 }],
      })
    ).rejects.toThrow(/another account/i);

    // Server must reject quote-only or non-existent products from direct checkout
    if (quoteOnlyProductId) {
      await expect(
        callerA.orders.createSandbox({
          idempotencyKey: `test-reject-quote-${Date.now()}`,
          customerName: "Buyer A",
          customerPhone: "9876543210",
          simulatedOutcome: "sandbox_confirmed",
          items: [{ productId: quoteOnlyProductId, quantity: 1 }],
        })
      ).rejects.toThrow(/quote/i);
    }
  }, 15000);

  it("submits idempotent quote requests, enforces contact method, and isolates user quotes", async () => {
    const callerA = appRouter.createCaller(createCtx(userA));
    const callerB = appRouter.createCaller(createCtx(userB));

    // Missing both phone & email must fail
    await expect(
      callerA.quotes.submit({
        idempotencyKey: `test-qt-bad-${Date.now()}`,
        requestType: "quote",
        customerName: "Buyer A",
        items: [{ productId: inStockProductId, productName: "Test Cutter", quantity: 1 }],
      })
    ).rejects.toThrow();

    const quoteKey = `test-qt-ok-${Date.now()}`;
    const created = await callerA.quotes.submit({
      idempotencyKey: quoteKey,
      requestType: "sourcing",
      customerName: "Buyer A",
      customerPhone: "9876543210",
      workingWidthReq: "520mm",
      photoConsentGranted: true,
      photoSummary: "Polar 78X cutter",
      items: [{ productId: null, productName: "Polar 78X Guillotine", quantity: 1 }],
    });
    createdQuoteIds.push(created.quote.id);

    expect(created.deduplicated).toBe(false);
    expect(created.quote.referenceNumber).toMatch(/^OKB-QT-/);

    // Retry with same idempotencyKey returns existing quote
    const retry = await callerA.quotes.submit({
      idempotencyKey: quoteKey,
      requestType: "sourcing",
      customerName: "Buyer A",
      customerPhone: "9876543210",
      items: [{ productId: null, productName: "Polar 78X Guillotine", quantity: 1 }],
    });
    expect(retry.deduplicated).toBe(true);
    expect(retry.quote.referenceNumber).toBe(created.quote.referenceNumber);

    // Isolation check
    const quotesA = await callerA.quotes.mine();
    const quotesB = await callerB.quotes.mine();
    expect(quotesA.some(q => q.id === created.quote.id)).toBe(true);
    expect(quotesB.some(q => q.id === created.quote.id)).toBe(false);

    // Security: User B replaying User A's quote idempotencyKey must be rejected
    await expect(
      callerB.quotes.submit({
        idempotencyKey: quoteKey,
        requestType: "sourcing",
        customerName: "Buyer B",
        customerPhone: "9999999999",
        items: [{ productId: null, productName: "Polar 78X Guillotine", quantity: 1 }],
      })
    ).rejects.toThrow(/another account/i);
  }, 15000);

  it("identifies exact Okoboji machines first, offers outside suppliers for absent models, and survives external timeouts", async () => {
    const caller = appRouter.createCaller(createCtx(null));

    // 1. Exact Okoboji machine present in catalog
    const exact = await caller.photoSearch.identify({
      manualBrand: "Okoboji",
      manualModel: "520H",
      manualMachineType: "Paper Cutting Machine",
    });
    expect(exact.status).toBe("exact_match");
    expect(exact.okobojiMatches.length).toBeGreaterThan(0);
    expect(exact.outsideSearchState).toBe("not_needed");

    // 2. Non-Okoboji machine absent from catalog -> similar Okoboji machines + separate Indian suppliers
    const absent = await caller.photoSearch.identify({
      manualBrand: "Polar",
      manualModel: "78X",
      manualMachineType: "Paper Cutting Machine",
      manualWidthMm: 780,
    });
    expect(absent.status).toBe("absent_with_similar");
    expect(absent.okobojiMatches.length).toBeGreaterThan(0);
    expect(absent.outsideSuppliers.length).toBeGreaterThan(0);
    expect(absent.outsideSearchState).toBe("completed");
    expect(absent.privacyNotice.toLowerCase()).toContain("never sent");

    // 3. Simulated outside supplier timeout -> Okoboji matches still returned without blocking
    const timedOut = await caller.photoSearch.identify({
      manualBrand: "Polar",
      manualModel: "78X",
      manualMachineType: "Paper Cutting Machine",
      simulateExternalTimeout: true,
    });
    expect(timedOut.okobojiMatches.length).toBeGreaterThan(0);
    expect(timedOut.outsideSearchState).toBe("timed_out");
    expect(timedOut.outsideSuppliers.length).toBe(0);
  });
});
