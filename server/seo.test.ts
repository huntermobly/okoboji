import express from "express";
import http from "http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getAllPublishedProducts } from "./db";
import { levenshtein, runUnifiedSearch } from "./searchEngine";
import { INDEXNOW_KEY, registerSeoRoutes, renderSeoHtml } from "./seo";

const BASE_TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Default Title</title>
    <meta name="description" content="Default desc" />
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

describe("Okoboji Technical SEO, GEO, Feeds & Unified Search", () => {
  let server: http.Server;
  let baseUrl: string;
  let sampleProductSlug = "";

  beforeAll(async () => {
    const products = await getAllPublishedProducts();
    sampleProductSlug = products[0]?.slug ?? "";

    const app = express();
    app.use(express.json());
    registerSeoRoutes(app);
    app.use("*", async (req, res, next) => {
      try {
        const { status, html } = await renderSeoHtml(req, BASE_TEMPLATE);
        res.status(status).type("text/html; charset=utf-8").send(html);
      } catch (err) {
        next(err);
      }
    });

    await new Promise<void>(resolve => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
  });

  const fetchWithPublicHost = (path: string) =>
    fetch(`${baseUrl}${path}`, {
      headers: {
        "X-Original-Host": "okoboji.example.com",
        "X-Forwarded-Proto": "https",
      },
      redirect: "manual",
    });

  it("serves robots.txt with explicit AI search bots BEFORE wildcard and Sitemap line", async () => {
    const res = await fetchWithPublicHost("/robots.txt");
    expect(res.status).toBe(200);
    const text = await res.text();
    const oaiIdx = text.indexOf("User-agent: OAI-SearchBot");
    const claudeIdx = text.indexOf("User-agent: Claude-SearchBot");
    const perpIdx = text.indexOf("User-agent: PerplexityBot");
    const chatgptUserIdx = text.indexOf("User-agent: ChatGPT-User");
    const wildcardIdx = text.indexOf("User-agent: *");

    expect(oaiIdx).toBeGreaterThan(-1);
    expect(claudeIdx).toBeGreaterThan(-1);
    expect(perpIdx).toBeGreaterThan(-1);
    expect(chatgptUserIdx).toBeGreaterThan(-1);
    expect(wildcardIdx).toBeGreaterThan(oaiIdx);
    expect(wildcardIdx).toBeGreaterThan(claudeIdx);
    expect(wildcardIdx).toBeGreaterThan(perpIdx);
    expect(text).toContain("Disallow: /cart");
    expect(text).toContain("Disallow: /*?q=");
    expect(text).toContain("Sitemap: https://okoboji.example.com/sitemap.xml");
  });

  it("serves valid XML sitemap index and child sitemaps including all published products", async () => {
    const indexRes = await fetchWithPublicHost("/sitemap.xml");
    expect(indexRes.status).toBe(200);
    const indexXml = await indexRes.text();
    expect(indexXml).toContain("<sitemapindex");
    expect(indexXml).toContain("https://okoboji.example.com/sitemap-products.xml");
    expect(indexXml).toContain("https://okoboji.example.com/sitemap-guides.xml");

    const prodRes = await fetchWithPublicHost("/sitemap-products.xml");
    expect(prodRes.status).toBe(200);
    const prodXml = await prodRes.text();
    expect(prodXml).toContain("<urlset");
    if (sampleProductSlug) {
      expect(prodXml).toContain(`https://okoboji.example.com/product/${sampleProductSlug}`);
    }
  });

  it("serves Google & Bing Merchant Center feeds with required fields", async () => {
    const gmcRes = await fetchWithPublicHost("/feeds/google-merchant.xml");
    expect(gmcRes.status).toBe(200);
    const gmcXml = await gmcRes.text();
    expect(gmcXml).toContain("xmlns:g=");
    expect(gmcXml).toContain("<g:brand>");
    expect(gmcXml).toContain("<g:availability>");
    expect(gmcXml).toContain("<g:product_highlight>");
    expect(gmcXml).toContain("<g:google_product_category>");

    const bingTsvRes = await fetchWithPublicHost("/feeds/bing-merchant.tsv");
    expect(bingTsvRes.status).toBe(200);
    const tsv = await bingTsvRes.text();
    expect(tsv.split("\n")[0]).toContain("id\ttitle\tlink\tprice");
  });

  it("serves /llms.txt, Markdown mirrors (.md), and IndexNow key file", async () => {
    const llmsRes = await fetchWithPublicHost("/llms.txt");
    expect(llmsRes.status).toBe(200);
    expect(await llmsRes.text()).toContain("# Okoboji Paper Studio");

    const keyRes = await fetchWithPublicHost(`/${INDEXNOW_KEY}.txt`);
    expect(keyRes.status).toBe(200);
    expect((await keyRes.text()).trim()).toBe(INDEXNOW_KEY);

    if (sampleProductSlug) {
      const mdRes = await fetchWithPublicHost(`/product/${sampleProductSlug}.md`);
      expect(mdRes.status).toBe(200);
      expect(await mdRes.text()).toContain("## Technical Specifications");
    }
  });

  it("server-renders rich HTML, per-route metadata, and valid JSON-LD on product, category, and guide routes", async () => {
    const homeRes = await fetchWithPublicHost("/");
    expect(homeRes.status).toBe(200);
    const homeHtml = await homeRes.text();
    expect(homeHtml).toContain('rel="canonical" href="https://okoboji.example.com/"');
    expect(homeHtml).toContain('"@type":"Organization"');
    expect(homeHtml).toContain('"@type":"WebSite"');
    expect(homeHtml).toContain('"@type":"SearchAction"');
    expect(homeHtml).toContain("<h1>Okoboji Paper Studio");

    if (sampleProductSlug) {
      const pRes = await fetchWithPublicHost(`/product/${sampleProductSlug}`);
      expect(pRes.status).toBe(200);
      const pHtml = await pRes.text();
      expect(pHtml).toContain('"@type":"Product"');
      expect(pHtml).toContain('"@type":"Offer"');
      expect(pHtml).toContain('"@type":"MerchantReturnPolicy"');
      expect(pHtml).toContain('"@type":"OfferShippingDetails"');
      expect(pHtml).toContain('"@type":"FAQPage"');
      expect(pHtml).toContain('"@type":"BreadcrumbList"');
      expect(pHtml).toContain('data-geo-snippet="true"');
      // Validate every JSON-LD block parses cleanly
      const scripts = [...pHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
      expect(scripts.length).toBeGreaterThanOrEqual(5);
      for (const m of scripts) {
        expect(() => JSON.parse(m[1])).not.toThrow();
      }
    }

    const guideRes = await fetchWithPublicHost("/guides/cardstock-gsm-creasing-and-scoring-guide");
    expect(guideRes.status).toBe(200);
    const guideHtml = await guideRes.text();
    expect(guideHtml).toContain('"@type":"Article"');
    expect(guideHtml).toContain('"@type":"HowTo"');
    expect(guideHtml).toContain('"@type":"FAQPage"');
  });

  it("enforces noindex on search/filtered pages, 301 clean URL redirects, and real HTTP 404s", async () => {
    const searchRes = await fetchWithPublicHost("/search?q=cutter");
    expect(searchRes.status).toBe(200);
    expect(await searchRes.text()).toContain('content="noindex, follow"');

    const filteredCatalogRes = await fetchWithPublicHost("/catalog?sort=price_asc");
    expect(filteredCatalogRes.status).toBe(200);
    expect(await filteredCatalogRes.text()).toContain('content="noindex, follow"');

    const upperRes = await fetchWithPublicHost("/Guides/");
    expect(upperRes.status).toBe(301);
    expect(upperRes.headers.get("location")).toBe("/guides");

    const missingProduct = await fetchWithPublicHost("/product/does-not-exist-99999");
    expect(missingProduct.status).toBe(404);
    expect(await missingProduct.text()).toContain('content="noindex, nofollow"');

    const unknownPage = await fetchWithPublicHost("/totally-missing-route");
    expect(unknownPage.status).toBe(404);
  });

  it("runs typo-tolerant and synonym-expanded unified search across products, categories, guides, and FAQs", async () => {
    expect(levenshtein("laminater", "laminator")).toBe(1);
    expect(levenshtein("guilotine", "guillotine")).toBe(1);

    const typoRes = await runUnifiedSearch({ q: "laminater", limit: 6, logQuery: false });
    expect(typoRes.totalProducts).toBeGreaterThan(0);

    const synonymRes = await runUnifiedSearch({ q: "card stock", limit: 6, logQuery: false });
    expect(synonymRes.guides.length).toBeGreaterThan(0);
    expect(synonymRes.faqs.length).toBeGreaterThan(0);
  });
});
