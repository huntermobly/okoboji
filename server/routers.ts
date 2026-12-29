import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import {
  clearUserCart,
  createSandboxOrder,
  getHomepageData,
  getProductBySlug,
  getProductsByIds,
  getUserCart,
  getUserOrders,
  getUserQuoteDraft,
  getUserQuoteRequests,
  getUserSavedItems,
  mergeGuestSavedItems,
  queryCatalog,
  removeUserQuoteDraftItem,
  searchSuggestions,
  setUserCartItem,
  submitQuoteRequest,
  toggleUserSavedItem,
  upsertUserQuoteDraftItem,
} from "./db";
import { analyzeMachinePhotos } from "./photoMatch";
import { getSearchAnalyticsSummary, runUnifiedSearch } from "./searchEngine";
import { pingIndexNow, resolvePublicOrigin } from "./seo";
import { adminRouter } from "./adminRouter";
import { getPublicStoreSettings } from "./settingsService";
import { validateCouponForSubtotal } from "./adminDb";

export const appRouter = router({
  system: systemRouter,
  admin: adminRouter,

  settings: router({
    public: publicProcedure.query(async () => getPublicStoreSettings()),
  }),

  coupons: router({
    validate: publicProcedure
      .input(
        z.object({
          code: z.string().min(1).max(64),
          subtotalInr: z.number().int().min(0),
        })
      )
      .query(async ({ input }) => validateCouponForSubtotal(input.code, input.subtotalInr)),
  }),

  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  catalog: router({
    homepage: publicProcedure.query(async () => {
      return getHomepageData();
    }),

    list: publicProcedure
      .input(
        z.object({
          q: z.string().optional(),
          process: z.string().optional(),
          category: z.string().optional(),
          job: z.string().optional(),
          driveType: z.string().optional(),
          minWidthMm: z.number().optional(),
          maxWidthMm: z.number().optional(),
          minPriceInr: z.number().optional(),
          maxPriceInr: z.number().optional(),
          availability: z.enum(["all", "in_stock", "backorder", "quote_only"]).optional(),
          sort: z
            .enum(["featured", "price_asc", "price_desc", "width_desc", "name_asc"])
            .optional(),
          page: z.number().int().min(1).optional(),
          pageSize: z.number().int().min(1).max(48).optional(),
        })
      )
      .query(async ({ input }) => {
        return queryCatalog(input);
      }),

    suggestions: publicProcedure
      .input(z.object({ q: z.string().min(1).max(120) }))
      .query(async ({ input }) => {
        return searchSuggestions(input.q, 6);
      }),

    bySlug: publicProcedure
      .input(z.object({ slug: z.string().min(1).max(220) }))
      .query(async ({ input }) => {
        const result = await getProductBySlug(input.slug);
        if (!result) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Machine not found" });
        }
        return result;
      }),

    byIds: publicProcedure
      .input(z.object({ ids: z.array(z.number().int().positive()).max(12) }))
      .query(async ({ input }) => {
        return getProductsByIds(input.ids);
      }),
  }),

  saved: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      return getUserSavedItems(ctx.user.id);
    }),

    toggle: protectedProcedure
      .input(
        z.object({
          productId: z.number().int().positive(),
          variantKey: z.string().max(80).optional(),
          expectedRevision: z.number().int().positive().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return toggleUserSavedItem(
          ctx.user.id,
          input.productId,
          input.variantKey ?? "standard",
          input.expectedRevision
        );
      }),

    mergeGuest: protectedProcedure
      .input(
        z.object({
          entries: z
            .array(
              z.object({
                productId: z.number().int().positive(),
                variantKey: z.string().max(80).optional(),
              })
            )
            .max(100),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return mergeGuestSavedItems(ctx.user.id, input.entries);
      }),
  }),

  cart: router({
    get: protectedProcedure.query(async ({ ctx }) => {
      return getUserCart(ctx.user.id);
    }),

    setItem: protectedProcedure
      .input(
        z.object({
          productId: z.number().int().positive(),
          quantity: z.number().int().min(0).max(20),
          variantKey: z.string().max(80).optional(),
          expectedRevision: z.number().int().positive().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        try {
          return await setUserCartItem(
            ctx.user.id,
            input.productId,
            input.quantity,
            input.variantKey ?? "standard",
            input.expectedRevision
          );
        } catch (err) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: err instanceof Error ? err.message : "Could not update cart",
          });
        }
      }),

    clear: protectedProcedure.mutation(async ({ ctx }) => {
      await clearUserCart(ctx.user.id);
      return { success: true };
    }),
  }),

  orders: router({
    createSandbox: publicProcedure
      .input(
        z.object({
          idempotencyKey: z.string().min(8).max(128),
          customerName: z.string().min(2).max(160),
          customerEmail: z.string().email().optional().or(z.literal("")),
          customerPhone: z.string().min(6).max(40).optional().or(z.literal("")),
          companyName: z.string().max(160).optional(),
          deliveryCity: z.string().max(120).optional(),
          deliveryAddress: z.string().max(500).optional(),
          notes: z.string().max(1000).optional(),
          couponCode: z.string().max(64).optional(),
          simulatedOutcome: z
            .enum(["sandbox_confirmed", "sandbox_pending", "sandbox_cancelled", "sandbox_failed"])
            .default("sandbox_confirmed"),
          items: z
            .array(
              z.object({
                productId: z.number().int().positive(),
                variantKey: z.string().max(80).optional(),
                quantity: z.number().int().min(1).max(20),
              })
            )
            .min(1)
            .max(20),
        })
      )
      .mutation(async ({ ctx, input }) => {
        try {
          return await createSandboxOrder({
            ...input,
            userId: ctx.user?.id ?? null,
          });
        } catch (err) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: err instanceof Error ? err.message : "Checkout failed",
          });
        }
      }),

    mine: protectedProcedure.query(async ({ ctx }) => {
      return getUserOrders(ctx.user.id);
    }),
  }),

  quotes: router({
    draft: protectedProcedure.query(async ({ ctx }) => {
      return getUserQuoteDraft(ctx.user.id);
    }),

    upsertDraftItem: protectedProcedure
      .input(
        z.object({
          draftItemId: z.number().int().positive().nullable().optional(),
          productId: z.number().int().positive().nullable().optional(),
          customModelName: z.string().max(240).nullable().optional(),
          quantity: z.number().int().min(0).max(50),
          notes: z.string().max(500).nullable().optional(),
          expectedRevision: z.number().int().positive().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return upsertUserQuoteDraftItem({
          userId: ctx.user.id,
          draftItemId: input.draftItemId ?? null,
          productId: input.productId ?? null,
          customModelName: input.customModelName ?? null,
          quantity: input.quantity,
          notes: input.notes ?? null,
          expectedRevision: input.expectedRevision,
        });
      }),

    removeDraftItem: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        return removeUserQuoteDraftItem(ctx.user.id, input.id);
      }),

    submit: publicProcedure
      .input(
        z.object({
          idempotencyKey: z.string().min(8).max(128),
          requestType: z.enum(["quote", "sourcing", "availability"]).default("quote"),
          customerName: z.string().min(2).max(160),
          customerPhone: z.string().max(40).optional(),
          customerEmail: z.string().email().optional().or(z.literal("")),
          companyName: z.string().max(160).optional(),
          deliveryLocation: z.string().max(160).optional(),
          workingWidthReq: z.string().max(120).optional(),
          jobDescription: z.string().max(2000).optional(),
          photoConsentGranted: z.boolean().default(false),
          photoSummary: z.string().max(1000).optional(),
          items: z
            .array(
              z.object({
                productId: z.number().int().positive().nullable().optional(),
                productName: z.string().min(1).max(255),
                sku: z.string().max(120).nullable().optional(),
                quantity: z.number().int().min(1).max(50),
              })
            )
            .min(1)
            .max(20),
        })
      )
      .mutation(async ({ ctx, input }) => {
        try {
          return await submitQuoteRequest({
            ...input,
            userId: ctx.user?.id ?? null,
          });
        } catch (err) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: err instanceof Error ? err.message : "Could not submit quote request",
          });
        }
      }),

    mine: protectedProcedure.query(async ({ ctx }) => {
      return getUserQuoteRequests(ctx.user.id);
    }),
  }),

  photoSearch: router({
    identify: publicProcedure
      .input(
        z.object({
          primaryImageDataUrl: z.string().max(13_000_000).optional(),
          labelImageDataUrl: z.string().max(13_000_000).optional(),
          manualBrand: z.string().max(120).optional(),
          manualModel: z.string().max(160).optional(),
          manualMachineType: z.string().max(160).optional(),
          manualWidthMm: z.number().int().min(50).max(3000).optional(),
          simulateExternalTimeout: z.boolean().optional(),
        })
      )
      .mutation(async ({ input }) => {
        return analyzeMachinePhotos(input);
      }),
  }),

  search: router({
    unified: publicProcedure
      .input(
        z.object({
          q: z.string().max(160),
          process: z.string().optional(),
          driveType: z.string().optional(),
          availability: z.enum(["all", "in_stock", "backorder", "quote_only"]).optional(),
          minWidthMm: z.number().optional(),
          maxWidthMm: z.number().optional(),
          minPriceInr: z.number().optional(),
          maxPriceInr: z.number().optional(),
          sort: z
            .enum(["relevance", "featured", "price_asc", "price_desc", "width_desc", "name_asc"])
            .optional(),
          limit: z.number().int().min(1).max(48).optional(),
          logQuery: z.boolean().optional(),
        })
      )
      .query(async ({ input }) => {
        return runUnifiedSearch(input);
      }),

    analytics: publicProcedure.query(async () => {
      return getSearchAnalyticsSummary();
    }),
  }),

  seo: router({
    pingIndexNow: publicProcedure
      .input(
        z.object({
          urls: z.array(z.string().min(1).max(300)).min(1).max(500).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const origin = resolvePublicOrigin(ctx.req);
        return pingIndexNow(
          input.urls ?? ["/", "/catalog", "/guides", "/about", "/support"],
          origin
        );
      }),
  }),
});

export type AppRouter = typeof appRouter;
