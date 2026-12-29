import type { Express, Request, Response } from "express";
import { paperStudioTokens } from "../shared/design-tokens";
import { sdk } from "./_core/sdk";
import {
  getProductBySlug,
  getUserCart,
  getUserOrders,
  getUserQuoteDraft,
  getUserQuoteRequests,
  getUserSavedItems,
  queryCatalog,
  setUserCartItem,
  toggleUserSavedItem,
} from "./db";
import { getSearchAnalyticsSummary, runUnifiedSearch } from "./searchEngine";
import { getPublicStoreSettings } from "./settingsService";
import { generateInventoryCsvExport } from "./inventoryService";

async function resolveOptionalUser(req: Request) {
  try {
    return await sdk.authenticateRequest(req);
  } catch {
    return null;
  }
}

function parseIfMatchRevision(req: Request): number | undefined {
  const header = req.header("if-match");
  if (!header) return undefined;
  const match = header.match(/rev-(\d+)/i);
  if (!match) return undefined;
  return Number(match[1]);
}

export const OPENAPI_V1_SPEC = {
  openapi: "3.1.0",
  info: {
    title: "Okoboji Paper Studio API",
    version: "1.0.0",
    description:
      "Versioned JSON API shared by the Okoboji Paper Studio web storefront and future native mobile clients. Private endpoints enforce account ownership and optimistic revision ETags (W/\"rev-N\").",
  },
  servers: [{ url: "/api/v1" }],
  paths: {
    "/products": {
      get: {
        summary: "List and filter Okoboji machines",
        parameters: [
          { name: "q", in: "query", schema: { type: "string" } },
          { name: "process", in: "query", schema: { type: "string" } },
          { name: "driveType", in: "query", schema: { type: "string" } },
          { name: "minWidthMm", in: "query", schema: { type: "integer" } },
          { name: "maxWidthMm", in: "query", schema: { type: "integer" } },
          { name: "availability", in: "query", schema: { type: "string" } },
          { name: "sort", in: "query", schema: { type: "string" } },
          { name: "page", in: "query", schema: { type: "integer" } },
        ],
        responses: { "200": { description: "Paginated catalog results with facets" } },
      },
    },
    "/products/{slug}": {
      get: {
        summary: "Retrieve machine details and related models by slug",
        parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "Product detail object" },
          "404": { description: "Machine not found" },
        },
      },
    },
    "/saved": {
      get: {
        summary: "Get signed-in buyer's saved machines with ETag revision",
        responses: {
          "200": { description: "Saved items and revision" },
          "401": { description: "Authentication required" },
        },
      },
      post: {
        summary: "Toggle a saved machine with optional If-Match ETag concurrency guard",
        responses: {
          "200": { description: "Updated saved list" },
          "409": { description: "Stale revision conflict with latest state" },
        },
      },
    },
    "/cart": {
      get: {
        summary: "Get signed-in buyer's cart with ETag revision",
        responses: { "200": { description: "Cart items and revision" } },
      },
      put: {
        summary: "Update cart item quantity with optional If-Match ETag concurrency guard",
        responses: {
          "200": { description: "Updated cart" },
          "409": { description: "Stale revision conflict with latest state" },
        },
      },
    },
    "/quotes": {
      get: {
        summary: "Get signed-in buyer's quote draft and submitted quote requests",
        responses: { "200": { description: "Quote draft and history" } },
      },
    },
    "/orders": {
      get: {
        summary: "Get signed-in buyer's sandbox order history",
        responses: { "200": { description: "Order history" } },
      },
    },
    "/design-tokens": {
      get: {
        summary: "Retrieve platform-neutral Paper Studio design tokens",
        responses: { "200": { description: "Design token document" } },
      },
    },
    "/settings/public": {
      get: {
        summary: "Retrieve live public storefront settings, contact config, tax mode, and feature flags",
        responses: { "200": { description: "Public store settings object" } },
      },
    },
    "/admin/export/products.csv": {
      get: {
        summary: "Download full WooCommerce-compatible machinery inventory CSV (admin role required)",
        responses: {
          "200": { description: "CSV export stream" },
          "403": { description: "Admin role required" },
        },
      },
    },
  },
  "x-deep-links": {
    product: "/product/{slug}",
    category: "/category/{processSlug}",
    catalogSearch: "/catalog?q={query}",
    compare: "/compare?ids={id1},{id2},{id3}",
    quote: "/quote",
    account: "/account",
  },
};

export function registerRestV1Routes(app: Express) {
  app.get("/api/v1/openapi.json", (_req: Request, res: Response) => {
    res.json(OPENAPI_V1_SPEC);
  });

  app.get("/api/v1/design-tokens", (_req: Request, res: Response) => {
    res.json(paperStudioTokens);
  });

  app.get("/api/v1/settings/public", async (_req: Request, res: Response) => {
    try {
      const settings = await getPublicStoreSettings();
      res.json(settings);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Settings error" });
    }
  });

  app.get("/api/v1/admin/export/products.csv", async (req: Request, res: Response) => {
    const user = await resolveOptionalUser(req);
    if (!user || user.role !== "admin") {
      res.status(403).json({ error: "Administrator access required" });
      return;
    }
    try {
      const csv = await generateInventoryCsvExport();
      const filename = `okoboji-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
      res
        .type("text/csv; charset=utf-8")
        .setHeader("Content-Disposition", `attachment; filename="${filename}"`)
        .send(csv);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "CSV export error" });
    }
  });

  app.get("/api/v1/search", async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === "string" ? req.query.q : "";
      const result = await runUnifiedSearch({
        q,
        process: typeof req.query.process === "string" ? req.query.process : undefined,
        driveType: typeof req.query.driveType === "string" ? req.query.driveType : undefined,
        limit: req.query.limit ? Number(req.query.limit) : 18,
        logQuery: req.query.log === "1" || req.query.log === "true",
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Search error" });
    }
  });

  app.get("/api/v1/search/analytics", async (_req: Request, res: Response) => {
    try {
      const summary = await getSearchAnalyticsSummary();
      res.json(summary);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Analytics error" });
    }
  });

  app.get("/api/v1/products", async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === "string" ? req.query.q : undefined;
      const processSlug = typeof req.query.process === "string" ? req.query.process : undefined;
      const category = typeof req.query.category === "string" ? req.query.category : undefined;
      const job = typeof req.query.job === "string" ? req.query.job : undefined;
      const driveType = typeof req.query.driveType === "string" ? req.query.driveType : undefined;
      const availability =
        typeof req.query.availability === "string"
          ? (req.query.availability as "all" | "in_stock" | "backorder" | "quote_only")
          : undefined;
      const allowedSorts = ["featured", "price_asc", "price_desc", "width_desc", "name_asc"] as const;
      const sort =
        typeof req.query.sort === "string" &&
        (allowedSorts as readonly string[]).includes(req.query.sort)
          ? (req.query.sort as (typeof allowedSorts)[number])
          : undefined;
      const minWidthMm = req.query.minWidthMm ? Number(req.query.minWidthMm) : undefined;
      const maxWidthMm = req.query.maxWidthMm ? Number(req.query.maxWidthMm) : undefined;
      const minPriceInr = req.query.minPriceInr ? Number(req.query.minPriceInr) : undefined;
      const maxPriceInr = req.query.maxPriceInr ? Number(req.query.maxPriceInr) : undefined;
      const page = req.query.page ? Number(req.query.page) : 1;
      const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 24;

      const result = await queryCatalog({
        q,
        process: processSlug,
        category,
        job,
        driveType,
        availability,
        sort,
        minWidthMm: Number.isFinite(minWidthMm) ? minWidthMm : undefined,
        maxWidthMm: Number.isFinite(maxWidthMm) ? maxWidthMm : undefined,
        minPriceInr: Number.isFinite(minPriceInr) ? minPriceInr : undefined,
        maxPriceInr: Number.isFinite(maxPriceInr) ? maxPriceInr : undefined,
        page: Number.isFinite(page) ? page : 1,
        pageSize: Number.isFinite(pageSize) ? pageSize : 24,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Catalog error" });
    }
  });

  app.get("/api/v1/products/:slug", async (req: Request, res: Response) => {
    try {
      const data = await getProductBySlug(req.params.slug);
      if (!data) {
        res.status(404).json({ error: "Product not found" });
        return;
      }
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Product error" });
    }
  });

  app.get("/api/v1/saved", async (req: Request, res: Response) => {
    const user = await resolveOptionalUser(req);
    if (!user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const data = await getUserSavedItems(user.id);
    res.setHeader("ETag", `W/"rev-${data.revision}"`);
    res.json(data);
  });

  app.post("/api/v1/saved", async (req: Request, res: Response) => {
    const user = await resolveOptionalUser(req);
    if (!user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const productId = Number(req.body?.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: "Valid productId is required" });
      return;
    }
    const expectedRev = parseIfMatchRevision(req) ?? req.body?.expectedRevision;
    const result = await toggleUserSavedItem(
      user.id,
      productId,
      String(req.body?.variantKey || "standard"),
      typeof expectedRev === "number" ? expectedRev : undefined
    );
    res.setHeader("ETag", `W/"rev-${result.revision}"`);
    if (result.conflict) {
      res.status(409).json(result);
      return;
    }
    res.json(result);
  });

  app.get("/api/v1/cart", async (req: Request, res: Response) => {
    const user = await resolveOptionalUser(req);
    if (!user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const data = await getUserCart(user.id);
    res.setHeader("ETag", `W/"rev-${data.revision}"`);
    res.json(data);
  });

  app.put("/api/v1/cart", async (req: Request, res: Response) => {
    const user = await resolveOptionalUser(req);
    if (!user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    try {
      const productId = Number(req.body?.productId);
      const quantity = Number(req.body?.quantity);
      const expectedRev = parseIfMatchRevision(req) ?? req.body?.expectedRevision;
      const result = await setUserCartItem(
        user.id,
        productId,
        quantity,
        String(req.body?.variantKey || "standard"),
        typeof expectedRev === "number" ? expectedRev : undefined
      );
      res.setHeader("ETag", `W/"rev-${result.revision}"`);
      if (result.conflict) {
        res.status(409).json(result);
        return;
      }
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Cart update error" });
    }
  });

  app.get("/api/v1/quotes", async (req: Request, res: Response) => {
    const user = await resolveOptionalUser(req);
    if (!user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const [draft, requests] = await Promise.all([
      getUserQuoteDraft(user.id),
      getUserQuoteRequests(user.id),
    ]);
    res.setHeader("ETag", `W/"rev-${draft.revision}"`);
    res.json({ draft, requests });
  });

  app.get("/api/v1/orders", async (req: Request, res: Response) => {
    const user = await resolveOptionalUser(req);
    if (!user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const list = await getUserOrders(user.id);
    res.json({ orders: list });
  });
}
