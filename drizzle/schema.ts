import {
  boolean,
  index,
  int,
  json,
  mediumtext,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export type ProductSpec = {
  label: string;
  value: string;
  key: string;
};

export type ProductFaq = {
  q: string;
  a: string;
};

export type ProductOfferBlock = {
  label: string;
  iconUrl?: string | null;
  whatsappNumber?: string | null;
  whatsappMessage?: string | null;
};

export const products = mysqlTable(
  "products",
  {
    id: int("id").autoincrement().primaryKey(),
    wpId: int("wpId").notNull().unique(),
    slug: varchar("slug", { length: 220 }).notNull().unique(),
    sku: varchar("sku", { length: 120 }),
    name: varchar("name", { length: 255 }).notNull(),
    modelName: varchar("modelName", { length: 180 }),
    brand: varchar("brand", { length: 100 }).default("Okoboji").notNull(),
    primaryProcess: varchar("primaryProcess", { length: 64 }).notNull(),
    categoryPath: varchar("categoryPath", { length: 255 }).notNull(),
    categorySlug: varchar("categorySlug", { length: 120 }).notNull(),
    subCategory: varchar("subCategory", { length: 120 }),
    jobTags: json("jobTags").$type<string[]>().notNull(),
    driveType: varchar("driveType", { length: 48 }),
    workingWidthMm: int("workingWidthMm"),
    maxThickness: varchar("maxThickness", { length: 64 }),
    sheetSize: varchar("sheetSize", { length: 64 }),
    weightKg: varchar("weightKg", { length: 48 }),
    lengthCm: varchar("lengthCm", { length: 24 }),
    widthCm: varchar("widthCm", { length: 24 }),
    heightCm: varchar("heightCm", { length: 24 }),
    footprintMm: varchar("footprintMm", { length: 120 }),
    powerSpec: varchar("powerSpec", { length: 120 }),
    speedSpec: varchar("speedSpec", { length: 120 }),
    shortDescription: text("shortDescription"),
    description: mediumtext("description"),
    specsJson: json("specsJson").$type<ProductSpec[]>().notNull(),
    keyFeaturesJson: json("keyFeaturesJson").$type<string[]>().notNull(),
    faqsJson: json("faqsJson").$type<ProductFaq[]>().notNull(),
    offerBlocksJson: json("offerBlocksJson").$type<ProductOfferBlock[]>(),
    regularPriceInr: int("regularPriceInr"),
    salePriceInr: int("salePriceInr"),
    costPriceInr: int("costPriceInr"),
    inStock: boolean("inStock").default(true).notNull(),
    stockStatus: mysqlEnum("stockStatus", [
      "in_stock",
      "backorder",
      "quote_only",
      "unavailable",
    ])
      .default("in_stock")
      .notNull(),
    stockQty: int("stockQty").default(1).notNull(),
    lowStockThreshold: int("lowStockThreshold").default(2).notNull(),
    reorderPoint: int("reorderPoint").default(3).notNull(),
    backordersAllowed: boolean("backordersAllowed").default(false).notNull(),
    taxStatus: varchar("taxStatus", { length: 32 }).default("taxable").notNull(),
    warehouseLocation: varchar("warehouseLocation", { length: 120 }),
    supplierName: varchar("supplierName", { length: 120 }),
    position: int("position").default(0).notNull(),
    imagesJson: json("imagesJson").$type<string[]>().notNull(),
    videoUrl: varchar("videoUrl", { length: 300 }),
    upsellSkusJson: json("upsellSkusJson").$type<string[]>().notNull(),
    crossSellSkusJson: json("crossSellSkusJson").$type<string[]>().notNull(),
    whatsappNumber: varchar("whatsappNumber", { length: 40 }),
    whatsappMessage: text("whatsappMessage"),
    liveDemoText: varchar("liveDemoText", { length: 120 }),
    liveDemoWhatsapp: varchar("liveDemoWhatsapp", { length: 40 }),
    liveDemoMessage: text("liveDemoMessage"),
    brandLogoUrl: varchar("brandLogoUrl", { length: 300 }),
    showroomText: varchar("showroomText", { length: 120 }),
    showroomUrl: varchar("showroomUrl", { length: 300 }),
    seoTitle: varchar("seoTitle", { length: 255 }),
    seoDescription: text("seoDescription"),
    merchantJsonLd: mediumtext("merchantJsonLd"),
    gmcCondition: varchar("gmcCondition", { length: 32 }).default("new"),
    searchKeywords: text("searchKeywords"),
    published: boolean("published").default(true).notNull(),
    featured: boolean("featured").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    index("idx_products_process").on(table.primaryProcess),
    index("idx_products_category_slug").on(table.categorySlug),
    index("idx_products_drive_type").on(table.driveType),
    index("idx_products_stock_status").on(table.stockStatus),
    index("idx_products_published_stock").on(table.published, table.stockQty),
  ]
);

export type Product = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;

export const userSyncState = mysqlTable("user_sync_state", {
  userId: int("userId").primaryKey(),
  savedRevision: int("savedRevision").default(1).notNull(),
  cartRevision: int("cartRevision").default(1).notNull(),
  quoteDraftRevision: int("quoteDraftRevision").default(1).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const savedItems = mysqlTable(
  "saved_items",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull(),
    productId: int("productId").notNull(),
    variantKey: varchar("variantKey", { length: 80 }).default("standard").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("uniq_saved_user_product_variant").on(
      table.userId,
      table.productId,
      table.variantKey
    ),
    index("idx_saved_user").on(table.userId),
  ]
);

export const cartItems = mysqlTable(
  "cart_items",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull(),
    productId: int("productId").notNull(),
    variantKey: varchar("variantKey", { length: 80 }).default("standard").notNull(),
    quantity: int("quantity").default(1).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("uniq_cart_user_product_variant").on(
      table.userId,
      table.productId,
      table.variantKey
    ),
    index("idx_cart_user").on(table.userId),
  ]
);

export const orders = mysqlTable(
  "orders",
  {
    id: int("id").autoincrement().primaryKey(),
    orderNumber: varchar("orderNumber", { length: 48 }).notNull().unique(),
    idempotencyKey: varchar("idempotencyKey", { length: 128 }).notNull().unique(),
    userId: int("userId"),
    customerName: varchar("customerName", { length: 160 }).notNull(),
    customerEmail: varchar("customerEmail", { length: 255 }),
    customerPhone: varchar("customerPhone", { length: 40 }),
    companyName: varchar("companyName", { length: 160 }),
    deliveryCity: varchar("deliveryCity", { length: 120 }),
    deliveryAddress: text("deliveryAddress"),
    subtotalInr: int("subtotalInr").notNull(),
    discountInr: int("discountInr").default(0).notNull(),
    couponCode: varchar("couponCode", { length: 64 }),
    taxInr: int("taxInr").default(0).notNull(),
    totalInr: int("totalInr").notNull(),
    paymentStatus: mysqlEnum("paymentStatus", [
      "sandbox_confirmed",
      "sandbox_pending",
      "sandbox_cancelled",
      "sandbox_failed",
    ])
      .default("sandbox_pending")
      .notNull(),
    orderStatus: mysqlEnum("orderStatus", [
      "confirmed",
      "pending_payment",
      "cancelled",
      "failed",
    ])
      .default("pending_payment")
      .notNull(),
    fulfillmentStatus: mysqlEnum("fulfillmentStatus", [
      "unfulfilled",
      "processing",
      "packed",
      "shipped",
      "delivered",
      "cancelled",
    ])
      .default("unfulfilled")
      .notNull(),
    trackingNumber: varchar("trackingNumber", { length: 120 }),
    carrier: varchar("carrier", { length: 80 }),
    adminNotes: text("adminNotes"),
    isSandbox: boolean("isSandbox").default(true).notNull(),
    notes: text("notes"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    index("idx_orders_user").on(table.userId),
    index("idx_orders_status").on(table.orderStatus, table.fulfillmentStatus),
  ]
);

export const orderItems = mysqlTable(
  "order_items",
  {
    id: int("id").autoincrement().primaryKey(),
    orderId: int("orderId").notNull(),
    productId: int("productId").notNull(),
    productName: varchar("productName", { length: 255 }).notNull(),
    sku: varchar("sku", { length: 120 }),
    variantKey: varchar("variantKey", { length: 80 }).default("standard").notNull(),
    unitPriceInr: int("unitPriceInr").notNull(),
    quantity: int("quantity").notNull(),
    lineTotalInr: int("lineTotalInr").notNull(),
  },
  table => [index("idx_order_items_order").on(table.orderId)]
);

export const orderEvents = mysqlTable(
  "order_events",
  {
    id: int("id").autoincrement().primaryKey(),
    orderId: int("orderId").notNull(),
    eventType: varchar("eventType", { length: 48 }).notNull(),
    fromStatus: varchar("fromStatus", { length: 48 }),
    toStatus: varchar("toStatus", { length: 48 }),
    note: text("note"),
    actorUserId: int("actorUserId"),
    actorName: varchar("actorName", { length: 160 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("idx_order_events_order").on(table.orderId)]
);

export const quoteDraftItems = mysqlTable(
  "quote_draft_items",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull(),
    productId: int("productId"),
    customModelName: varchar("customModelName", { length: 255 }),
    quantity: int("quantity").default(1).notNull(),
    notes: text("notes"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("idx_quote_drafts_user").on(table.userId)]
);

export type QuoteRequestItemEntry = {
  productId?: number | null;
  productName: string;
  sku?: string | null;
  quantity: number;
};

export const quoteRequests = mysqlTable(
  "quote_requests",
  {
    id: int("id").autoincrement().primaryKey(),
    referenceNumber: varchar("referenceNumber", { length: 48 }).notNull().unique(),
    idempotencyKey: varchar("idempotencyKey", { length: 128 }).notNull().unique(),
    userId: int("userId"),
    requestType: mysqlEnum("requestType", ["quote", "sourcing", "availability"])
      .default("quote")
      .notNull(),
    status: mysqlEnum("status", ["submitted", "reviewing", "quoted", "closed"])
      .default("submitted")
      .notNull(),
    customerName: varchar("customerName", { length: 160 }).notNull(),
    customerPhone: varchar("customerPhone", { length: 40 }),
    customerEmail: varchar("customerEmail", { length: 255 }),
    companyName: varchar("companyName", { length: 160 }),
    deliveryLocation: varchar("deliveryLocation", { length: 160 }),
    workingWidthReq: varchar("workingWidthReq", { length: 120 }),
    jobDescription: text("jobDescription"),
    photoConsentGranted: boolean("photoConsentGranted").default(false).notNull(),
    photoSummary: text("photoSummary"),
    itemsJson: json("itemsJson").$type<QuoteRequestItemEntry[]>().notNull(),
    quotedAmountInr: int("quotedAmountInr"),
    adminNotes: text("adminNotes"),
    assignedTo: varchar("assignedTo", { length: 120 }),
    convertedOrderId: int("convertedOrderId"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    index("idx_quotes_user").on(table.userId),
    index("idx_quotes_status").on(table.status),
  ]
);

export const inventoryTransactions = mysqlTable(
  "inventory_transactions",
  {
    id: int("id").autoincrement().primaryKey(),
    productId: int("productId").notNull(),
    sku: varchar("sku", { length: 120 }),
    productName: varchar("productName", { length: 255 }).notNull(),
    changeType: mysqlEnum("changeType", [
      "restock",
      "adjustment",
      "order_deduction",
      "order_release",
      "csv_import",
      "status_change",
    ])
      .default("adjustment")
      .notNull(),
    quantityDelta: int("quantityDelta").notNull(),
    previousQty: int("previousQty").notNull(),
    newQty: int("newQty").notNull(),
    previousStatus: varchar("previousStatus", { length: 32 }),
    newStatus: varchar("newStatus", { length: 32 }),
    referenceId: varchar("referenceId", { length: 80 }),
    reason: text("reason"),
    actorUserId: int("actorUserId"),
    actorName: varchar("actorName", { length: 160 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [
    index("idx_inv_tx_product").on(table.productId),
    index("idx_inv_tx_created").on(table.createdAt),
  ]
);

export const stockAlerts = mysqlTable(
  "stock_alerts",
  {
    id: int("id").autoincrement().primaryKey(),
    productId: int("productId").notNull(),
    sku: varchar("sku", { length: 120 }),
    productName: varchar("productName", { length: 255 }).notNull(),
    alertType: mysqlEnum("alertType", ["low_stock", "out_of_stock", "backorder"])
      .default("low_stock")
      .notNull(),
    status: mysqlEnum("status", ["open", "acknowledged", "resolved"])
      .default("open")
      .notNull(),
    currentQty: int("currentQty").notNull(),
    thresholdQty: int("thresholdQty").notNull(),
    acknowledgedBy: varchar("acknowledgedBy", { length: 160 }),
    resolvedAt: timestamp("resolvedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    index("idx_stock_alerts_product").on(table.productId),
    index("idx_stock_alerts_status").on(table.status),
  ]
);

export const storeSettings = mysqlTable(
  "store_settings",
  {
    settingKey: varchar("settingKey", { length: 80 }).primaryKey(),
    category: varchar("category", { length: 40 }).notNull(),
    valueJson: json("valueJson").$type<Record<string, unknown>>().notNull(),
    updatedBy: varchar("updatedBy", { length: 160 }),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("idx_settings_category").on(table.category)]
);

export const coupons = mysqlTable(
  "coupons",
  {
    id: int("id").autoincrement().primaryKey(),
    code: varchar("code", { length: 48 }).notNull().unique(),
    description: varchar("description", { length: 255 }),
    discountType: mysqlEnum("discountType", ["percentage", "fixed_inr"])
      .default("percentage")
      .notNull(),
    discountValue: int("discountValue").notNull(),
    minOrderInr: int("minOrderInr").default(0).notNull(),
    maxDiscountInr: int("maxDiscountInr"),
    maxUses: int("maxUses"),
    usedCount: int("usedCount").default(0).notNull(),
    active: boolean("active").default(true).notNull(),
    expiresAt: timestamp("expiresAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("idx_coupons_active").on(table.active)]
);

export const adminActivityLogs = mysqlTable(
  "admin_activity_logs",
  {
    id: int("id").autoincrement().primaryKey(),
    entityType: varchar("entityType", { length: 48 }).notNull(),
    entityId: varchar("entityId", { length: 80 }),
    action: varchar("action", { length: 64 }).notNull(),
    summary: varchar("summary", { length: 255 }).notNull(),
    detailsJson: json("detailsJson").$type<Record<string, unknown>>(),
    actorUserId: int("actorUserId"),
    actorName: varchar("actorName", { length: 160 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [
    index("idx_audit_entity").on(table.entityType, table.entityId),
    index("idx_audit_created").on(table.createdAt),
  ]
);

export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type OrderEvent = typeof orderEvents.$inferSelect;
export type QuoteRequest = typeof quoteRequests.$inferSelect;
export type InventoryTransaction = typeof inventoryTransactions.$inferSelect;
export type StockAlert = typeof stockAlerts.$inferSelect;
export type StoreSettingRow = typeof storeSettings.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;
export type AdminActivityLog = typeof adminActivityLogs.$inferSelect;
