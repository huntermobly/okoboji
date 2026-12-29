import { describe, expect, it } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { registerSeoRoutes, renderSeoHtml } from "./seo";
import { registerRestV1Routes } from "./restV1";

function createContext(role: "guest" | "user" | "admin"): TrpcContext {
  const user =
    role === "guest"
      ? null
      : {
          id: role === "admin" ? 900001 : 900002,
          openId: role === "admin" ? "test-admin-openid" : "test-buyer-openid",
          email: role === "admin" ? "admin@okoboji.test" : "buyer@okoboji.test",
          name: role === "admin" ? "Test Admin" : "Test Buyer",
          loginMethod: "test",
          role,
          createdAt: new Date(),
          updatedAt: new Date(),
          lastSignedIn: new Date(),
        };

  return {
    user,
    req: {
      protocol: "https",
      headers: { host: "okoboji.test" },
    } as TrpcContext["req"],
    res: {
      clearCookie: () => undefined,
    } as unknown as TrpcContext["res"],
  };
}

describe("Okoboji Backend — Admin Operations, Inventory, OMS, Coupons & Settings", () => {
  const guestCaller = appRouter.createCaller(createContext("guest"));
  const buyerCaller = appRouter.createCaller(createContext("user"));
  const adminCaller = appRouter.createCaller(createContext("admin"));

  it("enforces strict RBAC on admin procedures for guests and standard buyers", async () => {
    await expect(guestCaller.admin.dashboard()).rejects.toThrow();
    await expect(buyerCaller.admin.dashboard()).rejects.toThrow();
    await expect(buyerCaller.admin.settings.get()).rejects.toThrow();
    await expect(
      buyerCaller.admin.inventory.list({ page: 1, pageSize: 5 })
    ).rejects.toThrow();
  });

  it("returns executive dashboard summaries with all 224 CSV machines and enriched metadata", async () => {
    const summary = await adminCaller.admin.dashboard();
    expect(summary.kpis.totalProducts).toBeGreaterThanOrEqual(224);
    expect(summary.seoHealth.withOfferBlocks).toBeGreaterThanOrEqual(200);
    expect(summary.seoHealth.withMerchantJsonLd).toBeGreaterThanOrEqual(200);
    expect(summary.processBreakdown.length).toBeGreaterThan(0);
    expect(summary.activityTimeline.length).toBe(14);
    expect(summary.stockHealth.length).toBe(5);
  });

  it("supports full Product & CSV Metadata CRUD, JSON-LD validation, atomic stock ledger & alerts", async () => {
    const uniqueSlug = `test-guillotine-${Date.now()}`;
    const created = await adminCaller.admin.inventory.create({
      name: "Okoboji Test Hydraulic Guillotine 520X",
      slug: uniqueSlug,
      sku: `TEST-SKU-${Date.now()}`,
      primaryProcess: "cutting",
      categoryPath: "Paper Cutting Machines",
      regularPriceInr: 185000,
      salePriceInr: 175000,
      costPriceInr: 120000,
      stockStatus: "in_stock",
      stockQty: 6,
      lowStockThreshold: 3,
      lengthCm: "110",
      widthCm: "88",
      heightCm: "130",
      offerBlocksJson: [
        {
          label: "Live demo",
          whatsappNumber: "9212122666",
          whatsappMessage: "Demo for {product_name}",
        },
      ],
      merchantJsonLd: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Product",
        name: "Okoboji Test Hydraulic Guillotine 520X",
      }),
      published: true,
    });
    expect(created.id).toBeGreaterThan(0);
    expect(created.lengthCm).toBe("110");
    expect(created.offerBlocksJson?.length).toBe(1);

    // Rejects malformed Merchant JSON-LD
    await expect(
      adminCaller.admin.inventory.update({
        id: created.id,
        data: { merchantJsonLd: "{bad-json" },
      })
    ).rejects.toThrow();

    // Atomic stock deduction down to low-stock threshold creates ledger + open alert
    const adjusted = await adminCaller.admin.inventory.adjustStock({
      productId: created.id,
      mode: "set",
      quantity: 2,
      changeType: "adjustment",
      reason: "Test audit count",
    });
    expect(adjusted.stockQty).toBe(2);

    const ledger = await adminCaller.admin.inventory.ledger({ productId: created.id, limit: 10 });
    expect(ledger.some(row => row.previousQty === 6 && row.newQty === 2)).toBe(true);

    const alerts = await adminCaller.admin.inventory.alerts({ status: "open" });
    expect(alerts.some(a => a.productId === created.id && a.alertType === "low_stock")).toBe(true);

    // Restocking above threshold resolves alert automatically
    await adminCaller.admin.inventory.adjustStock({
      productId: created.id,
      mode: "delta",
      quantity: 8,
      changeType: "restock",
      reason: "Test restock",
    });
    const openAlertsAfter = await adminCaller.admin.inventory.alerts({ status: "open" });
    expect(openAlertsAfter.some(a => a.productId === created.id)).toBe(false);

    // Clean up test product
    const delRes = await adminCaller.admin.inventory.delete({ id: created.id });
    expect(delRes.deleted).toBe(true);
  });

  it("supports live settings updates, coupons, checkout GST + stock deduction, and OMS cancel restock", async () => {
    // Enable 18% GST and auto stock deduction/restore in settings
    const updatedSettings = await adminCaller.admin.settings.updateCommerce({
      applyGstAtCheckout: true,
      gstPercent: 18,
      allowCoupons: true,
    });
    expect(updatedSettings.commerce.applyGstAtCheckout).toBe(true);

    const publicSettings = await guestCaller.settings.public();
    expect(publicSettings.commerce.applyGstAtCheckout).toBe(true);
    expect(publicSettings.commerce.gstPercent).toBe(18);

    // Create a 10% coupon
    const code = `TEST10_${Date.now().toString().slice(-4)}`;
    const coupon = await adminCaller.admin.coupons.create({
      code,
      description: "Automated test 10% discount",
      discountType: "percentage",
      discountValue: 10,
      minOrderInr: 1000,
      active: true,
    });
    expect(coupon.code).toBe(code);

    // Pick a real in-stock priced product
    const inv = await adminCaller.admin.inventory.list({
      stockStatus: "in_stock",
      published: "published",
      page: 1,
      pageSize: 20,
    });
    const target = inv.items.find(p => (p.salePriceInr ?? p.regularPriceInr ?? 0) > 1000);
    expect(target).toBeDefined();
    if (!target) return;
    await adminCaller.admin.inventory.adjustStock({
      productId: target.id,
      mode: "set",
      quantity: 5,
      stockStatus: "in_stock",
      changeType: "restock",
      reason: "Seed qty for checkout deduction test",
    });
    const initialQty = 5;
    const unitPrice = target.salePriceInr ?? target.regularPriceInr!;

    try {
      // Validate coupon publicly
      const validation = await guestCaller.coupons.validate({ code, subtotalInr: unitPrice });
      expect(validation.valid).toBe(true);
      expect(validation.discountInr).toBe(Math.round(unitPrice * 0.1));

      // Place sandbox order with coupon + GST
      const orderRes = await buyerCaller.orders.createSandbox({
        idempotencyKey: `adm-test-ord-${Date.now()}`,
        customerName: "Print House Test",
        customerPhone: "9811112222",
        deliveryCity: "Pune",
        couponCode: code,
        simulatedOutcome: "sandbox_confirmed",
        items: [{ productId: target.id, quantity: 1 }],
      });
      const order = orderRes.order;
      expect(order.discountInr).toBe(Math.round(unitPrice * 0.1));
      expect(order.taxInr).toBe(Math.round((unitPrice - order.discountInr) * 0.18));
      expect(order.totalInr).toBe(unitPrice - order.discountInr + order.taxInr);

      // Stock deducted by 1
      const afterOrder = await adminCaller.admin.inventory.byId({ id: target.id });
      expect(afterOrder.stockQty).toBe(initialQty - 1);

      // Admin cancels order -> stock automatically restored!
      await adminCaller.admin.orders.update({
        orderId: order.id,
        orderStatus: "cancelled",
        fulfillmentStatus: "cancelled",
        eventNote: "Cancelled during test verification",
      });
      const afterCancel = await adminCaller.admin.inventory.byId({ id: target.id });
      expect(afterCancel.stockQty).toBe(initialQty);
    } finally {
      // Reset commerce settings and delete coupon
      await adminCaller.admin.settings.reset({ section: "commerce" });
      await adminCaller.admin.coupons.delete({ id: coupon.id });
    }
  });

  it("supports B2B quote pipeline and one-click conversion to OMS order", async () => {
    const quoteRes = await buyerCaller.quotes.submit({
      idempotencyKey: `adm-test-quote-${Date.now()}`,
      requestType: "quote",
      customerName: "Delhi Bindery Works",
      companyName: "Delhi Bindery Pvt Ltd",
      customerPhone: "9811000011",
      deliveryLocation: "New Delhi",
      items: [{ productId: null, productName: "Custom Hydraulic Trimmer 670mm", quantity: 1 }],
    });
    const quote = quoteRes.quote;

    await adminCaller.admin.quotes.update({
      quoteId: quote.id,
      status: "quoted",
      quotedAmountInr: 245000,
      assignedTo: "Senior Sales Desk",
      adminNotes: "Includes installation in NCR",
    });

    const convertedOrder = await adminCaller.admin.quotes.convertToOrder({ quoteId: quote.id });
    expect(convertedOrder.orderNumber).toMatch(/^OKB-B2B-/);
    expect(convertedOrder.totalInr).toBe(245000);
    expect(convertedOrder.orderStatus).toBe("pending_payment");
  });

  it("exports CSV catalog, audits SEO snippets, and serves /admin as noindex + Disallow /admin in robots.txt", async () => {
    const exported = await adminCaller.admin.inventory.exportCsv();
    expect(exported.csv.length).toBeGreaterThan(1000);
    expect(exported.csv).toContain("Name");
    expect(exported.csv).toContain("Meta: _okoboji_custom_merchant_json");

    const seoAudit = await adminCaller.admin.seo.audit({ page: 1, pageSize: 10 });
    expect(seoAudit.total).toBeGreaterThanOrEqual(224);
    expect(seoAudit.avgScore).toBeGreaterThan(50);

    // Verify Express endpoints for /robots.txt, /api/v1/settings/public, and /admin SSR noindex
    const app = express();
    registerSeoRoutes(app);
    registerRestV1Routes(app);
    const server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", () => resolve()));
    try {
      const port = (server.address() as AddressInfo).port;
      const robotsRes = await fetch(`http://127.0.0.1:${port}/robots.txt`);
      expect(robotsRes.status).toBe(200);
      expect(await robotsRes.text()).toContain("Disallow: /admin");

      const settingsRes = await fetch(`http://127.0.0.1:${port}/api/v1/settings/public`);
      expect(settingsRes.status).toBe(200);
      const settingsJson = (await settingsRes.json()) as { general: { storeName: string } };
      expect(settingsJson.general.storeName).toBeTruthy();
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
    }

    const adminSsr = await renderSeoHtml(
      {
        originalUrl: "/admin/inventory",
        url: "/admin/inventory",
        query: {},
        protocol: "https",
        get: () => "okoboji.test",
      } as unknown as express.Request,
      "<!doctype html><html><head><title>x</title></head><body><div id=\"root\"></div></body></html>"
    );
    expect(adminSsr.status).toBe(200);
    expect(adminSsr.html).toContain('content="noindex, nofollow"');
  });
});
