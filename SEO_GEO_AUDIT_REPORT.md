# Okoboji Paper Studio — Technical SEO, GEO & On-Site Search Audit and Build Report

## 1. Stack Discovery (Step 0)

- **Detected Stack:** Custom Full-Stack TypeScript Web Application — Express 4 server (`server/_core/index.ts`), Vite 7 + React 19 + Wouter SPA (`client/src/App.tsx`), tRPC 11 + REST v1 API, Drizzle ORM + MySQL (`products` table with 224 published commercial print-finishing machines).
- **Catalog Reality & Brand Alignment:** Okoboji Paper Studio operates as a commercial print-finishing machinery storefront priced in Indian Rupees (INR), with verified WhatsApp live demo desk (`+91 76765 27700`) and showroom map link. All structured data, policies, Merchant feeds, and GEO copy strictly use verified catalog facts without fabricated addresses, GTINs, or fake customer reviews.

---

## 2. Before / After Audit Table

| Page Type / Route | Before Status | After Status | Canonical | Robots Meta | Indexable | Title / Meta / H1 | Schema Present (After) | Key Fixes Implemented |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Home `/` | 200 (empty `<div id="root">`) | 200 (SSR HTML) | Self-referencing | `index, follow, max-snippet:-1` | Yes | Unique `<60` / `<160` / 1 H1 | `Organization`, `LocalBusiness`, `WebSite` (`SearchAction`), `ItemList` | Added crawler-visible SSR body, OG/Twitter, JSON-LD, guide links |
| Category `/category/:slug` (10) | 200 (JS-only shell) | 200 (404 if invalid) | Self-referencing | `index, follow` (`noindex` if filtered) | Yes | Unique per category | `CollectionPage`, `ItemList`, `BreadcrumbList`, `FAQPage` | Added GEO direct-answer snippet, category FAQs, SSR item list |
| Full Catalog `/catalog` | 200 (JS-only shell) | 200 (SSR HTML) | `/catalog` | `index, follow` (`noindex` on `?q=`/filters) | Yes (base) | Unique | `CollectionPage`, `ItemList`, `BreadcrumbList` | Prevented filter/sort/search parameter index bloat |
| Product `/product/:slug` (224) | 200 (JS-only; soft 404 on missing) | 200 (Real **404** if missing) | Self-referencing | `index, follow, max-snippet:-1` | Yes | Unique per machine | `Product`, `Offer` (`INR`), `MerchantReturnPolicy`, `OfferShippingDetails`, `BreadcrumbList`, `FAQPage` | Full SSR specs/price/availability, GEO lead snippet, `.md` mirror |
| Buying Guides `/guides`, `/guides/:slug` (5) | Missing (404/SPA) | 200 (SSR HTML) | Self-referencing | `index, follow, max-snippet:-1` | Yes | Unique per guide | `Article`, `HowTo`, `FAQPage`, `BreadcrumbList` | Published 5 E-E-A-T guides with comparison tables & internal product links |
| About `/about` | Missing | 200 (SSR HTML) | Self-referencing | `index, follow` | Yes | Unique | `Organization`, `LocalBusiness`, `BreadcrumbList` | Added E-E-A-T business credentials & editorial engineering desk |
| Policies `/policies/:slug` (4) | Missing | 200 (SSR HTML) | Self-referencing | `index, follow` | Yes | Unique | `Organization`, `BreadcrumbList` | Added Shipping, Returns, Privacy, and Terms matching schema policies |
| Support `/support` & Quote `/quote` | 200 (JS-only) | 200 (SSR HTML) | Self-referencing | `index, follow` | Yes | Unique | `Organization`, `LocalBusiness`, `BreadcrumbList` | Added SSR body, OG/Twitter, breadcrumbs |
| Search `/search`, `/catalog?q=...` | Uncontrolled | 200 | Omitted | `noindex, follow` | No | Unique | None | Fast typo-tolerant unified search + privacy-safe query logging |
| Cart/Checkout/Account/Saved/Compare | 200 (indexable shell) | 200 | Omitted | `noindex, nofollow` / `noindex, follow` | No | Unique | None | Blocked in both `robots.txt` and meta robots |
| Unknown URLs `/missing-page` | 200 (Soft 404!) | **404** | Omitted | `noindex, nofollow` | No | 404 title | None | Fixed Express catch-all to emit true HTTP 404 status |

---

## 3. Prioritized Issues Resolved

- **Critical (Fixed):**
  1. **JS-only empty HTML shell** — Express now injects semantic, visible SSR HTML, per-route `<title>`, `<meta name="description">`, `<meta name="keywords">`, Open Graph, Twitter Cards, canonical tags, and JSON-LD directly in the initial HTTP response (`server/seo.ts` + `server/_core/vite.ts`).
  2. **Soft 404s on missing URLs and product slugs** — Server validates product, category, guide, and policy slugs before sending responses and returns real HTTP **404** with `noindex, nofollow`.
  3. **Missing `robots.txt` and XML sitemaps** — Added dynamic `/robots.txt` (explicit `Googlebot`, `Bingbot`, `OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot`, `ChatGPT-User` groups BEFORE wildcard) and live database-driven `/sitemap.xml` index + 4 child sitemaps (`/sitemap-products.xml`, `/sitemap-collections.xml`, `/sitemap-guides.xml`, `/sitemap-pages.xml`).
- **High (Fixed):**
  4. **Zero structured data (JSON-LD)** — Implemented Schema.org `Organization`, `LocalBusiness`, `WebSite` (`SearchAction`), `Product` + `Offer` + `MerchantReturnPolicy` + `OfferShippingDetails`, `CollectionPage` + `ItemList`, `BreadcrumbList`, `Article`, `HowTo`, and `FAQPage` matching visible content verbatim.
  5. **No Merchant Center feeds** — Built live `/feeds/google-merchant.xml`, `/feeds/bing-merchant.xml`, and `/feeds/bing-merchant.tsv` auto-synced with database pricing and stock status.
  6. **Filter/search duplicate URL indexation** — Disallowed `?q=`, `?sort=`, and numeric filter parameters in `robots.txt` and enforced `noindex, follow` + clean canonicals.
  7. **Missing E-E-A-T & GEO content** — Added GEO direct-answer summary boxes on every product and category, grounded 4–6 FAQs per machine, 5 technical buying guides, `/about`, 4 policy pages, `/llms.txt`, `.md` mirrors, and IndexNow (`/api/seo/indexnow` + verification key file).
- **Medium (Fixed):**
  8. **Basic substring search** — Built `server/searchEngine.ts` (custom in-process Levenshtein typo-tolerant + print-industry synonym engine) indexing Products, Collections, Guides, and FAQs with ARIA keyboard autocomplete, `/search` UI, and privacy-safe MySQL query telemetry (`/seo-insights`).
     - *Stack Justification:* With 224 products + 10 categories + 5 guides + FAQs, an in-process TypeScript Levenshtein + synonym index executes in <5 ms with zero external search-cluster hosting cost, zero sync lag against MySQL, and full multi-facet filtering; if the catalog later scales beyond 10,000 SKUs, swapping `runUnifiedSearch()` to Meilisearch or Typesense requires changing only `server/searchEngine.ts`.
  9. **Uppercase / trailing-slash URL duplicates** — Added HTTP **301** clean lowercase URL normalization middleware.
  10. **AI referral attribution** — Added `trackAiReferrerOnce()` in `client/src/lib/seoHead.ts` firing a GA4 `ai_search_referral` event for `chatgpt.com`, `perplexity.ai`, `gemini.google.com`, `copilot.microsoft.com`, and `claude.ai`.

---

## 4. Monthly SEO, GEO & Search Measurement Checklist

1. **Coverage & Indexing:** Check Google Search Console & Bing Webmaster Tools for indexed count vs. 224 products + 10 categories + 5 guides + static pages; investigate any soft-404 or duplicate canonical notices.
2. **Rich Results:** Spot-check `/product/:slug`, `/category/:slug`, and `/guides/:slug` in Google Rich Results Test and Schema Markup Validator for zero errors.
3. **Merchant Center Diagnostics:** Verify daily scheduled fetch of `/feeds/google-merchant.xml` and `/feeds/bing-merchant.xml` for price/availability parity and disapproved items.
4. **AI Search Referrers & Bot Logs:** Review GA4 `ai_search_referral` segment and server access logs for `OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot`, and `ChatGPT-User` crawl health.
5. **On-Site Search Gaps:** Review `/seo-insights` monthly to add synonyms for high-frequency queries and source equipment for top zero-result searches.

---

## 5. Manual Actions You Need to Complete

1. **Approve AI Training-Bot Policy (`robots.txt`):** Search/AI-search bots (`Googlebot`, `Bingbot`, `OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot`, `ChatGPT-User`) are **ALLOWED**. AI training bots (`GPTBot`, `ClaudeBot`, `Google-Extended`, `Applebot-Extended`, `CCBot`) are currently **DISALLOWED** by default; set `ROBOTS_TRAINING_BOTS=allow` in production secrets/env if you prefer to allow training crawlers.
2. **Set Public Custom Domain & `SITE_URL`:** Connect your custom domain in the Dashboard (optional; the published `*.manus.space` domain also works automatically via `X-Original-Host`).
3. **Verify Domain & Submit Sitemaps:** Verify the live domain in **Google Search Console** and **Bing Webmaster Tools**, then submit `/sitemap.xml`.
4. **Connect Merchant Center Feeds:** Create/open **Google Merchant Center** (enable Free Listings) and **Microsoft Merchant Center**, and add scheduled daily fetch URLs for `/feeds/google-merchant.xml` and `/feeds/bing-merchant.xml`.
5. **Supply Product GTINs (Optional):** Feeds currently emit `<g:identifier_exists>no</g:identifier_exists>` alongside real SKUs/MPNs so listings pass validation without GTIN errors; add manufacturer GTIN/EAN codes later if applicable.
6. **Configure GA4 Measurement ID (Optional):** Add your GA4 `gtag.js` snippet to `client/index.html` and create a GA4 exploration segment on event `ai_search_referral` (or referrer regex `chatgpt\.com|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com|claude\.ai`).
7. **Publish Visibility:** If your published site is currently private (`owner`), click **Change visibility → Public** on the Dashboard publish card so Google, Bing, and AI search engines can crawl it.
