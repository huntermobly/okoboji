# Okoboji Paper Studio — Product Requirements

## 1. Standing Platform & On-Site SEO / GEO Role
- Every public storefront page (`/`, `/catalog`, `/category/:slug`, `/product/:slug`, `/guides`, `/guides/:slug`, `/about`, `/support`, `/policies/:slug`) must be fully indexable for search engines and AI search systems with crawler-visible server-rendered HTML, structured JSON-LD snippets (`Product`, `Offer`, `FAQPage`, `BreadcrumbList`, `CollectionPage`, `Article`, `HowTo`, `Organization`, `LocalBusiness`, `WebSite`), `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/product/:slug.md`, and Merchant Center feeds.
- All important searchable product and guide facts (pricing, availability, working width, drive type, sheet size, FAQs, specs, offer blocks) are surfaced as clear structured snippets (`data-geo-snippet="true"` and Schema.org JSON-LD).
- Administrative routes (`/admin`, `/admin/*`) must be non-indexable (`noindex, nofollow`) and disallowed in `/robots.txt`.

## 2. Storefront Requirements (Preserved & Connected to Backend)
- Serve all 224 verified Okoboji commercial print-finishing machines in Indian Rupees (INR) with accurate availability (`in_stock`, `backorder`, `quote_only`, `unavailable`), never inventing unverified specs or prices.
- Preserve Paper Studio editorial light theme (`#F7F2E8`, `#FFFCF6`, `#211E1B`, `#62584E`, `#A34F2A`, `#D8CABB`), Bodoni Moda + Manrope typography, cross-device Saved/Cart/Quote sync with optimistic concurrency revisions, idempotent sandbox checkout, B2B quote & sourcing submission, machine photo match, and typo-tolerant unified search.
- Connect storefront surfaces dynamically to live backend settings and enriched CSV product metadata:
  - Display each product's real WooCommerce metadata (`Offer Blocks`: Live demo, Insurance, Finance, Service; custom Live Demo WhatsApp CTA & message template; custom WhatsApp inquiry template; machine dimensions L×W×H cm; brand logo; custom Merchant JSON-LD).
  - Apply live store settings (store announcement banner, contact WhatsApp & showroom URL, GST toggle/percentage, return/shipping policy terms, feature flags) across the storefront and SSR SEO engine.
  - Allow buyers to apply valid admin-configured coupon codes at checkout.

## 3. Backend Operations & Admin Console Requirements
Protected by strict Role-Based Access Control (`adminProcedure` requiring `users.role === "admin"`):
1. **Executive Dashboard with All Summaries**:
   - Real-time KPI cards: Total Orders & Revenue (GMV), Active B2B Quotes & Pipeline Value, Catalog SKU Count & Inventory Valuation (INR), Stock Health (In Stock / Low Stock / Backorder / Out of Stock / Quote Only), Published vs. Draft SKUs, Active Coupons, and Registered Buyers.
   - Visual charts (Recharts): Process/Category inventory & valuation breakdown, Stock Health distribution, and Order/Quote activity timeline.
   - Actionable panels: Open Low-Stock Alerts with quick restock, Recent Orders, Pending B2B Quotes, Recent Admin Activity Audit Log, and On-Site SEO/GEO Health summary.
2. **Inventory & Full Product Metadata Management**:
   - Searchable, filterable SKU table (by process, stock status, low-stock flag, published state, missing SEO/metadata).
   - Atomic stock adjustment workflow (add/remove/set quantity + status + reason) that writes to an immutable `inventory_transactions` ledger and auto-reconciles `stock_alerts`.
   - Full Product Create/Edit editor covering core info, INR pricing & optional COGS/margin, inventory thresholds/backorder/warehouse/supplier, technical specs, FAQs, Offer Blocks (Live demo/Insurance/Finance/Service), WhatsApp/Live Demo templates, physical dimensions (L/W/H cm, weight), SEO title/description/keywords, and custom Schema.org Merchant JSON-LD.
   - Bulk operations (bulk status update, bulk stock adjustment, bulk publish/unpublish, bulk percentage price adjustment).
   - WooCommerce-compatible CSV Import (preview + upsert all 84 columns of product data & metadata) and full CSV Export.
3. **Order Management System (OMS)**:
   - List, search, and filter orders by order status, payment status, and fulfillment status.
   - Order detail drawer with line items, buyer/shipping details, validated status & fulfillment transitions, tracking number & carrier entry, internal notes, immutable `order_events` timeline, and automatic stock deduction/restoration hooks.
4. **B2B Quote & Sourcing Pipeline**:
   - Manage customer quote, sourcing, and availability requests (`submitted -> reviewing -> quoted -> closed`), set quoted INR value, add internal engineering notes, and convert a quoted B2B request into a tracked order in one click.
5. **Promotions & Coupons Manager**:
   - Create, edit, toggle, and track usage of percentage or fixed-INR discount codes with minimum order value and optional expiry date.
6. **Customers & CRM Directory**:
   - View registered buyer accounts with aggregated order count, total INR spend, quote count, last sign-in, and admin role management (preventing accidental self-demotion of the last admin).
7. **On-Site SEO, GEO & AI Snippets Center**:
   - Audit every product's SEO & snippet readiness score (SEO title length, meta description, structured specs, FAQs, custom Merchant JSON-LD, images).
   - Inline quick-edit of SEO title/description/Merchant JSON-LD per SKU, one-click IndexNow submission, and direct inspection links for `/sitemap.xml`, `/robots.txt`, `/llms.txt`, and Google/Bing Merchant feeds.
8. **Dynamic Store Settings & Feature Flags**:
   - Persistent MySQL-backed configuration across 6 tabs: General & Announcement Banner, Contact & Showroom, Commerce/GST/Shipping/Returns, Inventory & Low-Stock Alert Rules, On-Site SEO & AI Search (GEO), and Storefront Feature Flags.
   - Extensible key-category JSON architecture so future modules can register settings without breaking migrations.
9. **Immutable Audit Trail**:
   - Record all administrative mutations (`admin_activity_logs`, `inventory_transactions`, `order_events`) for operational accountability.
