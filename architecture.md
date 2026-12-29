# Okoboji Paper Studio — System Architecture & Design

## 1. Platform & Stack
- **Runtime**: Full-stack TypeScript web application (Express 4 + tRPC v11 + REST v1 + Drizzle ORM on MySQL, React 19 + Vite 7 + Tailwind CSS v4 + Wouter + Recharts).
- **Database**: Managed MySQL (`mysql2` connection pool with 240s idle timeout and automatic read-statement retry). All schema updates are strictly additive Drizzle migrations (`drizzle-kit generate && drizzle-kit migrate`).
- **Authentication & RBAC**: Manus OAuth session cookie (`webdev_app_session`, `SameSite=None; Secure; HttpOnly`) with `users.role` (`user | admin`). Storefront browsing and guest checkout/quote submission remain public; account sync uses `protectedProcedure`; all backend administration APIs enforce `adminProcedure` (403 Forbidden for non-admin users).
- **SEO & GEO Engine (`server/seo.ts`)**: Server-side rendered crawler-visible HTML, per-route metadata, canonical URLs, JSON-LD (`Organization`, `LocalBusiness`, `WebSite`, `Product`, `Offer`, `FAQPage`, `BreadcrumbList`, `CollectionPage`, `Article`, `HowTo`), `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/product/:slug.md`, Google/Bing Merchant Center feeds, and IndexNow ping. All `/admin` and `/admin/*` routes are strictly marked `noindex, nofollow` and disallowed in `/robots.txt`.

## 2. Visual Design System (Paper Studio — Preserved Across Storefront & Admin)
- **Design Movement**: Editorial Workshop Print-Studio Minimalism (inspired by German/Japanese pressroom technical manuals and warm archival paper stocks).
- **Core Principles**: Tactile warmth over sterile SaaS gloss; tabular numeric precision for INR pricing, stock counts, and working widths; hairline linen borders over drop shadows; calm high-contrast hierarchy.
- **Color Philosophy**:
  - **Paper (`#F7F2E8`)**: Primary canvas — warm unbleached archival paper reducing glare during long technical catalog and inventory sessions.
  - **Porcelain (`#FFFCF6`)**: Elevated card, table, and modal surface.
  - **Ink (`#211E1B`)**: Primary typography and primary action buttons — crisp press-ink contrast.
  - **Umber (`#62584E`)**: Secondary labels, metadata, and axis text.
  - **Terracotta (`#A34F2A`)**: Signature brand color — editorial accent rules, active navigation states, key CTAs, and low-stock urgency highlights.
  - **Linen (`#D8CABB`)**: 1px structural dividers and form borders.
- **Layout Paradigm**: Storefront uses editorial split compositions; `/admin` uses a dedicated Paper Studio Operations Shell with a fixed collapsible dark-ink/porcelain left rail, sticky operational top bar (search, low-stock alert pill, "View Storefront" shortcut), and structured KPI + data-table + slide-over drawer workspace.
- **Signature Elements**: 2px Terracotta studio rule (`studio-rule`), sharp 0–2px archival corners on cards and inputs, tabular numerals (`tabular-nums`) for all INR currency and SKU stock quantities.
- **Interaction Philosophy**: Instant inline validation, optimistic/confirmed feedback via Sonner toasts, immutable audit logging on every stock, order, quote, coupon, and settings mutation.
- **Animation**: Subtle 150ms opacity/border transitions; zero bouncy gimmicks.
- **Typography System**: `Bodoni Moda` (`font-editorial`) for editorial page titles and KPI figures; `Manrope` for UI chrome, tables, forms, and tabular numbers.
- **Brand Essence**: *Verified commercial print-finishing machinery, engineered for Indian pressrooms and studios.* — **Precise, Tactile, Dependable.**
- **Brand Voice**: Grounded, specification-led, no generic fluff. Examples: *"224 verified print-finishing machines with transparent INR pricing and Bangalore showroom support."* / *"Adjust unit counts with a tracked reason — every stock change writes to the ledger."*
- **Wordmark & Logo**: Custom Okoboji mark (`/images/okoboji-logo.png`, referenced in `app.config.ts`).
- **Signature Brand Color**: Terracotta (`#A34F2A`).

## 3. Data Architecture (`drizzle/schema.ts`)
### Core Storefront & Enriched Product Metadata
- **`products`**: All 224 machinery SKUs with full WooCommerce CSV data & metadata:
  - Specs & taxonomy: `wpId, slug, sku, name, modelName, brand, primaryProcess, categoryPath, categorySlug, subCategory, jobTags, driveType, workingWidthMm, maxThickness, sheetSize, weightKg, lengthCm, widthCm, heightCm, footprintMm, powerSpec, speedSpec, specsJson, keyFeaturesJson, faqsJson`.
  - Pricing & inventory control: `regularPriceInr, salePriceInr, costPriceInr, inStock, stockStatus, stockQty, lowStockThreshold, reorderPoint, backordersAllowed, taxStatus, warehouseLocation, supplierName, position`.
  - Rich Okoboji CSV metadata: `offerBlocksJson` (Live demo / Insurance / Finance / Service with icons, URLs, WhatsApp numbers & templates), `liveDemoText, liveDemoWhatsapp, liveDemoMessage, whatsappNumber, whatsappMessage, showroomText, showroomUrl, brandLogoUrl, merchantJsonLd, gmcCondition`.
  - SEO/GEO: `seoTitle, seoDescription, searchKeywords, published, featured`.
- **`users`**, **`user_sync_state`**, **`saved_items`**, **`cart_items`**, **`quote_draft_items`**: Cross-device buyer sync with optimistic concurrency revisions.

### Operations, OMS, Inventory, Promotions & Dynamic Configuration
- **`inventory_transactions`**: Immutable stock movement ledger (`restock | adjustment | order_deduction | order_release | csv_import | backorder_update`) capturing `previousQty, newQty, quantityDelta, previousStatus, newStatus, referenceId, reason, actorUserId, actorName`.
- **`stock_alerts`**: Deduplicated low-stock and out-of-stock alerts with status (`open | acknowledged | resolved`), threshold snapshot, and auto-reconciliation on stock mutations.
- **`orders`** & **`order_items`** & **`order_events`**: Full Order Management System (OMS) with idempotency keys, coupon discount tracking (`couponCode, discountInr`), fulfillment statuses (`unfulfilled | processing | packed | shipped | delivered | cancelled`), tracking/carrier metadata, admin notes, and an immutable `order_events` timeline.
- **`quote_requests`**: B2B quote & sourcing pipeline (`submitted -> reviewing -> quoted -> closed`) with `quotedAmountInr`, `adminNotes`, `assignedTo`, `convertedOrderId`, and one-click conversion to an order.
- **`coupons`**: Storewide/category promo & discount engine (`percentage | fixed_inr`, min order INR, max uses, expiry, active flag) validated server-side at checkout.
- **`store_settings`**: Typed dynamic configuration & feature flags (`general`, `contact`, `commerce`, `inventory`, `seo`, `features`) cached with immediate invalidation on update and consumed live by both the storefront UI and `server/seo.ts`.
- **`admin_activity_logs`**: Immutable operational audit trail recording product CRUD, stock adjustments, CSV imports, order/quote transitions, coupon changes, SEO IndexNow pings, and settings saves.

## 4. Backend Service & API Topology
- `server/settingsService.ts`: Typed store settings defaults, DB persistence, memory cache with invalidation, and public vs. admin projections.
- `server/inventoryService.ts`: Atomic stock adjustment with ledger insert, automatic `stock_alerts` reconciliation, bulk stock/price/status updates, CSV parser/importer (all 84 WooCommerce columns), and full CSV exporter.
- `server/adminDb.ts`: Executive Dashboard aggregations (GMV/revenue, order & quote KPIs, catalog valuation & margin estimates, stock health breakdown, category distribution, 14-day activity trend, SEO/GEO coverage audit), OMS transitions with stock hooks, B2B quote pipeline + quote-to-order conversion, Coupons CRUD + checkout validator, Customers/CRM directory, and Audit log queries.
- `server/adminRouter.ts`: RBAC-protected `admin.*` tRPC router mounted into `server/routers.ts`.
- `server/routers.ts`: Public `settings.public`, `coupons.validate`, `catalog.*`, `orders.*` (connected to live GST/coupon/stock-deduction settings), `quotes.*`, `search.*`, `seo.*`, and `admin.*`.
- `server/restV1.ts`: Versioned REST v1 API (`/api/v1/settings/public`, `/api/v1/admin/summary`, `/api/v1/admin/export/products.csv`, OpenAPI 3.1 spec).

## 5. Frontend Integration
- **Admin Console (`/admin`, `/admin/:section`)**: Modular Paper Studio backend workspace with sections:
  1. **Dashboard** — Executive KPI cards, Recharts revenue/order & category/stock charts, low-stock alert panel, recent orders/quotes/audit feed, SEO readiness card.
  2. **Inventory** — Searchable/filterable 224-SKU data table, inline stock adjuster (+ ledger history modal), Create/Edit Product & Full Metadata drawer (specs, FAQs, Offer Blocks, WhatsApp/Live Demo templates, dimensions, COGS, SEO & Custom Merchant JSON-LD), bulk actions, and WooCommerce CSV Import/Export modal.
  3. **Orders (OMS)** — Order list, status filters, detail drawer with validated status/fulfillment transitions, tracking number/carrier entry, and timeline events.
  4. **Quotes & B2B** — Quote & sourcing queue, quoted INR entry, status workflow, internal notes, and one-click Convert to Order.
  5. **Coupons** — Discount code creation, activation toggle, usage tracking.
  6. **Customers** — Buyer CRM table with orders, spend, quotes, and role management.
  7. **SEO & GEO Center** — Live per-product SEO/snippet completeness audit, quick inline SEO title/description editor, Merchant JSON-LD inspector, IndexNow bulk ping, and feed verification links.
  8. **Settings** — Tabbed dynamic configuration (General & Announcement Bar, WhatsApp & Showroom, Commerce/Tax/Shipping, Inventory & Alerts, SEO & AI Search, Feature Flags).
- **Live Storefront Connection**:
  - `StoreContext` fetches `settings.public` so announcement banner, WhatsApp/live demo numbers, showroom URL, tax rate, and feature flags dynamically update the storefront without code changes.
  - `ProductDetail.tsx` renders each machine's CSV `offerBlocksJson` (Live demo, Insurance, Finance, Service), personalized WhatsApp/Live Demo message templates, dimensions, and custom SEO/Merchant metadata.
  - `Checkout.tsx` supports live coupon code validation and dynamic GST calculation based on Admin Settings.
  - `StudioHeader.tsx` & `Account.tsx` surface an "Admin Console" entry point cleanly when signed in as an admin.
