import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { adminProcedure, router } from "./_core/trpc";
import {
  convertQuoteToOrder,
  createAdminProduct,
  createCoupon,
  deleteAdminProduct,
  deleteCoupon,
  getAdminProductById,
  getDashboardSummary,
  getSeoAuditReport,
  listAdminAuditLogs,
  listAdminCustomers,
  listAdminOrders,
  listAdminProducts,
  listAdminQuotes,
  listCoupons,
  updateAdminOrder,
  updateAdminProduct,
  updateAdminQuote,
  updateCoupon,
  updateCustomerRole,
} from "./adminDb";
import {
  adjustProductStock,
  bulkUpdateInventory,
  commitCsvImport,
  generateInventoryCsvExport,
  getInventoryLedger,
  listStockAlerts,
  previewCsvImport,
  syncAllStockAlerts,
  updateStockAlertStatus,
} from "./inventoryService";
import { pingIndexNow, resolvePublicOrigin } from "./seo";
import {
  getStoreSettings,
  resetStoreSettingsSection,
  updateStoreSettingsSection,
} from "./settingsService";

const stockStatusEnum = z.enum(["in_stock", "backorder", "quote_only", "unavailable"]);

const productSpecSchema = z.object({
  label: z.string().min(1).max(120),
  value: z.string().min(1).max(300),
  key: z.string().min(1).max(120),
});

const productFaqSchema = z.object({
  q: z.string().min(2).max(400),
  a: z.string().min(2).max(1200),
});

const productOfferBlockSchema = z.object({
  label: z.string().min(1).max(120),
  iconUrl: z.string().max(400).nullable().optional(),
  whatsappNumber: z.string().max(40).nullable().optional(),
  whatsappMessage: z.string().max(600).nullable().optional(),
});

const productUpsertSchema = z.object({
  name: z.string().min(2).max(250),
  slug: z.string().max(220).optional(),
  sku: z.string().max(118).nullable().optional(),
  modelName: z.string().max(175).nullable().optional(),
  brand: z.string().max(96).optional(),
  primaryProcess: z.string().min(2).max(64),
  categoryPath: z.string().min(2).max(250),
  subCategory: z.string().max(118).nullable().optional(),
  driveType: z.string().max(46).nullable().optional(),
  workingWidthMm: z.number().int().min(10).max(5000).nullable().optional(),
  maxThickness: z.string().max(62).nullable().optional(),
  sheetSize: z.string().max(62).nullable().optional(),
  weightKg: z.string().max(46).nullable().optional(),
  lengthCm: z.string().max(22).nullable().optional(),
  widthCm: z.string().max(22).nullable().optional(),
  heightCm: z.string().max(22).nullable().optional(),
  footprintMm: z.string().max(118).nullable().optional(),
  powerSpec: z.string().max(118).nullable().optional(),
  speedSpec: z.string().max(118).nullable().optional(),
  shortDescription: z.string().max(4000).nullable().optional(),
  description: z.string().max(30000).nullable().optional(),
  regularPriceInr: z.number().int().min(0).max(100_000_000).nullable().optional(),
  salePriceInr: z.number().int().min(0).max(100_000_000).nullable().optional(),
  costPriceInr: z.number().int().min(0).max(100_000_000).nullable().optional(),
  stockStatus: stockStatusEnum,
  stockQty: z.number().int().min(0).max(100_000),
  lowStockThreshold: z.number().int().min(1).max(1000).optional(),
  reorderPoint: z.number().int().min(1).max(1000).optional(),
  backordersAllowed: z.boolean().optional(),
  taxStatus: z.string().max(30).optional(),
  warehouseLocation: z.string().max(118).nullable().optional(),
  supplierName: z.string().max(118).nullable().optional(),
  imagesJson: z.array(z.string().max(400)).max(20).optional(),
  videoUrl: z.string().max(295).nullable().optional(),
  specsJson: z.array(productSpecSchema).max(40).optional(),
  keyFeaturesJson: z.array(z.string().max(300)).max(20).optional(),
  faqsJson: z.array(productFaqSchema).max(15).optional(),
  offerBlocksJson: z.array(productOfferBlockSchema).max(10).optional(),
  whatsappNumber: z.string().max(38).nullable().optional(),
  whatsappMessage: z.string().max(800).nullable().optional(),
  liveDemoText: z.string().max(118).nullable().optional(),
  liveDemoWhatsapp: z.string().max(38).nullable().optional(),
  liveDemoMessage: z.string().max(800).nullable().optional(),
  brandLogoUrl: z.string().max(295).nullable().optional(),
  showroomText: z.string().max(118).nullable().optional(),
  showroomUrl: z.string().max(295).nullable().optional(),
  seoTitle: z.string().max(250).nullable().optional(),
  seoDescription: z.string().max(600).nullable().optional(),
  merchantJsonLd: z.string().max(25000).nullable().optional(),
  gmcCondition: z.string().max(30).nullable().optional(),
  searchKeywords: z.string().max(1000).nullable().optional(),
  published: z.boolean().optional(),
  featured: z.boolean().optional(),
});

function wrapAdminError(err: unknown): never {
  if (err instanceof TRPCError) throw err;
  throw new TRPCError({
    code: "BAD_REQUEST",
    message: err instanceof Error ? err.message : "Admin operation failed",
  });
}

export const adminRouter = router({
  dashboard: adminProcedure.query(async () => {
    return getDashboardSummary();
  }),

  inventory: router({
    list: adminProcedure
      .input(
        z.object({
          q: z.string().optional(),
          process: z.string().optional(),
          stockStatus: z
            .enum(["all", "in_stock", "backorder", "quote_only", "unavailable", "low_stock"])
            .optional(),
          published: z.enum(["all", "published", "draft"]).optional(),
          sort: z
            .enum(["updated_desc", "name_asc", "stock_asc", "price_desc", "price_asc"])
            .optional(),
          page: z.number().int().min(1).optional(),
          pageSize: z.number().int().min(1).max(100).optional(),
        })
      )
      .query(async ({ input }) => listAdminProducts(input)),

    byId: adminProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ input }) => {
        const product = await getAdminProductById(input.id);
        if (!product) throw new TRPCError({ code: "NOT_FOUND", message: "Product not found" });
        return product;
      }),

    create: adminProcedure.input(productUpsertSchema).mutation(async ({ ctx, input }) => {
      try {
        const created = await createAdminProduct(input, { id: ctx.user.id, name: ctx.user.name });
        const settings = await getStoreSettings();
        if (settings.seo.autoPingIndexNowOnSave && created.published) {
          const origin = resolvePublicOrigin(ctx.req);
          pingIndexNow([`/product/${created.slug}`], origin).catch(() => undefined);
        }
        return created;
      } catch (err) {
        wrapAdminError(err);
      }
    }),

    update: adminProcedure
      .input(z.object({ id: z.number().int().positive(), data: productUpsertSchema.partial() }))
      .mutation(async ({ ctx, input }) => {
        try {
          const updated = await updateAdminProduct(input.id, input.data, {
            id: ctx.user.id,
            name: ctx.user.name,
          });
          const settings = await getStoreSettings();
          if (settings.seo.autoPingIndexNowOnSave && updated.published) {
            const origin = resolvePublicOrigin(ctx.req);
            pingIndexNow([`/product/${updated.slug}`], origin).catch(() => undefined);
          }
          return updated;
        } catch (err) {
          wrapAdminError(err);
        }
      }),

    delete: adminProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        try {
          return await deleteAdminProduct(input.id, { id: ctx.user.id, name: ctx.user.name });
        } catch (err) {
          wrapAdminError(err);
        }
      }),

    adjustStock: adminProcedure
      .input(
        z.object({
          productId: z.number().int().positive(),
          mode: z.enum(["set", "delta"]),
          quantity: z.number().int().min(-10000).max(100000),
          stockStatus: stockStatusEnum.optional(),
          changeType: z.enum(["restock", "adjustment", "status_change"]).default("adjustment"),
          reason: z.string().max(400).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        try {
          return await adjustProductStock({
            ...input,
            actor: { id: ctx.user.id, name: ctx.user.name },
          });
        } catch (err) {
          wrapAdminError(err);
        }
      }),

    bulkAction: adminProcedure
      .input(
        z.object({
          productIds: z.array(z.number().int().positive()).min(1).max(250),
          action: z.enum([
            "set_status",
            "publish",
            "unpublish",
            "adjust_qty",
            "adjust_price_percent",
            "set_low_stock_threshold",
          ]),
          stockStatus: stockStatusEnum.optional(),
          quantityDelta: z.number().int().min(-1000).max(1000).optional(),
          pricePercentDelta: z.number().min(-80).max(200).optional(),
          lowStockThreshold: z.number().int().min(1).max(500).optional(),
          reason: z.string().max(300).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        try {
          return await bulkUpdateInventory({
            ...input,
            actor: { id: ctx.user.id, name: ctx.user.name },
          });
        } catch (err) {
          wrapAdminError(err);
        }
      }),

    ledger: adminProcedure
      .input(
        z.object({
          productId: z.number().int().positive().optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
      )
      .query(async ({ input }) => getInventoryLedger(input)),

    alerts: adminProcedure
      .input(z.object({ status: z.enum(["all", "open", "acknowledged", "resolved"]).optional() }))
      .query(async ({ input }) => listStockAlerts(input.status)),

    syncAlerts: adminProcedure.mutation(async () => syncAllStockAlerts()),

    updateAlert: adminProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          status: z.enum(["open", "acknowledged", "resolved"]),
        })
      )
      .mutation(async ({ ctx, input }) =>
        updateStockAlertStatus(input.id, input.status, { id: ctx.user.id, name: ctx.user.name })
      ),

    previewCsv: adminProcedure
      .input(z.object({ csvContent: z.string().min(10).max(8_000_000) }))
      .mutation(async ({ input }) => {
        try {
          return await previewCsvImport(input.csvContent);
        } catch (err) {
          wrapAdminError(err);
        }
      }),

    importCsv: adminProcedure
      .input(z.object({ csvContent: z.string().min(10).max(8_000_000) }))
      .mutation(async ({ ctx, input }) => {
        try {
          return await commitCsvImport(input.csvContent, {
            id: ctx.user.id,
            name: ctx.user.name,
          });
        } catch (err) {
          wrapAdminError(err);
        }
      }),

    exportCsv: adminProcedure.query(async () => {
      const csv = await generateInventoryCsvExport();
      return {
        filename: `okoboji-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
        csv,
      };
    }),
  }),

  orders: router({
    list: adminProcedure
      .input(
        z.object({
          q: z.string().optional(),
          orderStatus: z
            .enum(["all", "confirmed", "pending_payment", "cancelled", "failed"])
            .optional(),
          fulfillmentStatus: z
            .enum(["all", "unfulfilled", "processing", "packed", "shipped", "delivered", "cancelled"])
            .optional(),
        })
      )
      .query(async ({ input }) => listAdminOrders(input)),

    update: adminProcedure
      .input(
        z.object({
          orderId: z.number().int().positive(),
          orderStatus: z.enum(["confirmed", "pending_payment", "cancelled", "failed"]).optional(),
          fulfillmentStatus: z
            .enum(["unfulfilled", "processing", "packed", "shipped", "delivered", "cancelled"])
            .optional(),
          trackingNumber: z.string().max(120).nullable().optional(),
          carrier: z.string().max(80).nullable().optional(),
          adminNotes: z.string().max(2000).nullable().optional(),
          eventNote: z.string().max(400).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        try {
          return await updateAdminOrder({
            ...input,
            actor: { id: ctx.user.id, name: ctx.user.name },
          });
        } catch (err) {
          wrapAdminError(err);
        }
      }),
  }),

  quotes: router({
    list: adminProcedure
      .input(
        z.object({
          q: z.string().optional(),
          status: z.enum(["all", "submitted", "reviewing", "quoted", "closed"]).optional(),
          requestType: z.enum(["all", "quote", "sourcing", "availability"]).optional(),
        })
      )
      .query(async ({ input }) => listAdminQuotes(input)),

    update: adminProcedure
      .input(
        z.object({
          quoteId: z.number().int().positive(),
          status: z.enum(["submitted", "reviewing", "quoted", "closed"]).optional(),
          quotedAmountInr: z.number().int().min(0).max(500_000_000).nullable().optional(),
          adminNotes: z.string().max(2000).nullable().optional(),
          assignedTo: z.string().max(120).nullable().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        try {
          return await updateAdminQuote({
            ...input,
            actor: { id: ctx.user.id, name: ctx.user.name },
          });
        } catch (err) {
          wrapAdminError(err);
        }
      }),

    convertToOrder: adminProcedure
      .input(z.object({ quoteId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        try {
          return await convertQuoteToOrder(input.quoteId, {
            id: ctx.user.id,
            name: ctx.user.name,
          });
        } catch (err) {
          wrapAdminError(err);
        }
      }),
  }),

  coupons: router({
    list: adminProcedure.query(async () => listCoupons()),

    create: adminProcedure
      .input(
        z.object({
          code: z.string().min(3).max(48),
          description: z.string().max(250).nullable().optional(),
          discountType: z.enum(["percentage", "fixed_inr"]),
          discountValue: z.number().int().min(1).max(10_000_000),
          minOrderInr: z.number().int().min(0).optional(),
          maxDiscountInr: z.number().int().min(1).nullable().optional(),
          maxUses: z.number().int().min(1).nullable().optional(),
          active: z.boolean().optional(),
          expiresAt: z.string().nullable().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        try {
          return await createCoupon(input, { id: ctx.user.id, name: ctx.user.name });
        } catch (err) {
          wrapAdminError(err);
        }
      }),

    update: adminProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          description: z.string().max(250).nullable().optional(),
          discountValue: z.number().int().min(1).max(10_000_000).optional(),
          minOrderInr: z.number().int().min(0).optional(),
          maxDiscountInr: z.number().int().min(1).nullable().optional(),
          maxUses: z.number().int().min(1).nullable().optional(),
          active: z.boolean().optional(),
          expiresAt: z.string().nullable().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        try {
          const { id, ...patch } = input;
          return await updateCoupon(id, patch, { id: ctx.user.id, name: ctx.user.name });
        } catch (err) {
          wrapAdminError(err);
        }
      }),

    delete: adminProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        try {
          return await deleteCoupon(input.id, { id: ctx.user.id, name: ctx.user.name });
        } catch (err) {
          wrapAdminError(err);
        }
      }),
  }),

  customers: router({
    list: adminProcedure
      .input(z.object({ q: z.string().optional() }))
      .query(async ({ input }) => listAdminCustomers(input.q)),

    setRole: adminProcedure
      .input(z.object({ userId: z.number().int().positive(), role: z.enum(["user", "admin"]) }))
      .mutation(async ({ ctx, input }) => {
        try {
          return await updateCustomerRole(input.userId, input.role, {
            id: ctx.user.id,
            name: ctx.user.name,
          });
        } catch (err) {
          wrapAdminError(err);
        }
      }),
  }),

  seo: router({
    audit: adminProcedure
      .input(
        z.object({
          q: z.string().optional(),
          onlyIssues: z.boolean().optional(),
          page: z.number().int().min(1).optional(),
          pageSize: z.number().int().min(1).max(100).optional(),
        })
      )
      .query(async ({ input }) => getSeoAuditReport(input)),

    quickUpdate: adminProcedure
      .input(
        z.object({
          productId: z.number().int().positive(),
          seoTitle: z.string().max(250).nullable().optional(),
          seoDescription: z.string().max(600).nullable().optional(),
          merchantJsonLd: z.string().max(25000).nullable().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        try {
          const updated = await updateAdminProduct(
            input.productId,
            {
              seoTitle: input.seoTitle,
              seoDescription: input.seoDescription,
              merchantJsonLd: input.merchantJsonLd,
            },
            { id: ctx.user.id, name: ctx.user.name }
          );
          const settings = await getStoreSettings();
          if (settings.seo.autoPingIndexNowOnSave && updated.published) {
            const origin = resolvePublicOrigin(ctx.req);
            pingIndexNow([`/product/${updated.slug}`], origin).catch(() => undefined);
          }
          return updated;
        } catch (err) {
          wrapAdminError(err);
        }
      }),

    pingAllCoreUrls: adminProcedure.mutation(async ({ ctx }) => {
      const origin = resolvePublicOrigin(ctx.req);
      return pingIndexNow(
        [
          "/",
          "/catalog",
          "/guides",
          "/about",
          "/support",
          "/category/cutting",
          "/category/binding",
          "/category/creasing",
          "/category/laminating",
        ],
        origin
      );
    }),
  }),

  settings: router({
    get: adminProcedure.query(async () => getStoreSettings(true)),

    updateGeneral: adminProcedure
      .input(
        z.object({
          storeName: z.string().min(2).max(120).optional(),
          tagline: z.string().max(240).optional(),
          announcementEnabled: z.boolean().optional(),
          announcementText: z.string().max(280).optional(),
          announcementLink: z.string().max(200).optional(),
          supportEmail: z.string().max(160).optional(),
          businessHours: z.string().max(160).optional(),
        })
      )
      .mutation(async ({ ctx, input }) =>
        updateStoreSettingsSection("general", input, { id: ctx.user.id, name: ctx.user.name })
      ),

    updateContact: adminProcedure
      .input(
        z.object({
          whatsappNumber: z.string().max(32).optional(),
          whatsappDisplay: z.string().max(40).optional(),
          defaultWhatsappMessage: z.string().max(500).optional(),
          liveDemoWhatsapp: z.string().max(32).optional(),
          liveDemoLabel: z.string().max(80).optional(),
          showroomLabel: z.string().max(120).optional(),
          showroomAddress: z.string().max(240).optional(),
          showroomMapUrl: z.string().max(300).optional(),
        })
      )
      .mutation(async ({ ctx, input }) =>
        updateStoreSettingsSection("contact", input, { id: ctx.user.id, name: ctx.user.name })
      ),

    updateCommerce: adminProcedure
      .input(
        z.object({
          checkoutMode: z.enum(["sandbox", "quote_only"]).optional(),
          applyGstAtCheckout: z.boolean().optional(),
          gstPercent: z.number().min(0).max(28).optional(),
          freeShippingThresholdInr: z.number().int().min(0).optional(),
          handlingDaysMin: z.number().int().min(0).max(30).optional(),
          handlingDaysMax: z.number().int().min(0).max(60).optional(),
          transitDaysMin: z.number().int().min(1).max(30).optional(),
          transitDaysMax: z.number().int().min(1).max(60).optional(),
          returnWindowDays: z.number().int().min(0).max(90).optional(),
          allowGuestCheckout: z.boolean().optional(),
          allowCoupons: z.boolean().optional(),
        })
      )
      .mutation(async ({ ctx, input }) =>
        updateStoreSettingsSection("commerce", input, { id: ctx.user.id, name: ctx.user.name })
      ),

    updateInventory: adminProcedure
      .input(
        z.object({
          globalLowStockThreshold: z.number().int().min(1).max(500).optional(),
          defaultReorderPoint: z.number().int().min(1).max(500).optional(),
          autoMarkOutOfStockAtZero: z.boolean().optional(),
          autoDeductStockOnOrder: z.boolean().optional(),
          autoRestoreStockOnCancel: z.boolean().optional(),
          enableLowStockAlerts: z.boolean().optional(),
        })
      )
      .mutation(async ({ ctx, input }) =>
        updateStoreSettingsSection("inventory", input, { id: ctx.user.id, name: ctx.user.name })
      ),

    updateSeo: adminProcedure
      .input(
        z.object({
          siteUrlOverride: z.string().max(240).optional(),
          titleSuffix: z.string().max(60).optional(),
          defaultMetaDescription: z.string().max(320).optional(),
          indexNowEnabled: z.boolean().optional(),
          autoPingIndexNowOnSave: z.boolean().optional(),
          enableLlmsTxt: z.boolean().optional(),
          enableProductMarkdownMirror: z.boolean().optional(),
          enableMerchantFeed: z.boolean().optional(),
          googleAnalyticsId: z.string().max(48).optional(),
          searchConsoleVerification: z.string().max(120).optional(),
        })
      )
      .mutation(async ({ ctx, input }) =>
        updateStoreSettingsSection("seo", input, { id: ctx.user.id, name: ctx.user.name })
      ),

    updateFeatures: adminProcedure
      .input(
        z.object({
          enablePhotoSearch: z.boolean().optional(),
          enableCompare: z.boolean().optional(),
          enableOfferBlocks: z.boolean().optional(),
          enableDirectCartCheckout: z.boolean().optional(),
          enableQuoteWorkflow: z.boolean().optional(),
        })
      )
      .mutation(async ({ ctx, input }) =>
        updateStoreSettingsSection("features", input, { id: ctx.user.id, name: ctx.user.name })
      ),

    reset: adminProcedure
      .input(
        z.object({
          section: z.enum(["general", "contact", "commerce", "inventory", "seo", "features", "all"]),
        })
      )
      .mutation(async ({ ctx, input }) =>
        resetStoreSettingsSection(input.section, { id: ctx.user.id, name: ctx.user.name })
      ),
  }),

  auditLogs: adminProcedure
    .input(
      z.object({
        entityType: z.string().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      })
    )
    .query(async ({ input }) => listAdminAuditLogs(input)),
});
