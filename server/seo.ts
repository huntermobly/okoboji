import type { Express, Request, Response } from "express";
import type { Product } from "../drizzle/schema";
import {
  ALL_PROCESSES,
  formatInr,
  PRIMARY_FOUR_PROCESSES,
  resolveBuyAction,
  SHOP_BY_JOBS,
} from "../shared/catalog";
import {
  buildCategoryFaqs,
  buildCategoryGeoSummary,
  buildProductFaqs,
  buildProductGeoSummary,
  EDITORIAL_GUIDES,
  getGuideBySlug,
  getPolicyBySlug,
  OKOBOJI_BRAND,
  POLICY_PAGES,
} from "../shared/seoContent";
import {
  getAllPublishedProducts,
  getHomepageData,
  getProductBySlug,
  queryCatalog,
} from "./db";
import { getStoreSettings } from "./settingsService";
import type { StoreSettingsConfig } from "../shared/settings";

export const INDEXNOW_KEY =
  (process.env.INDEXNOW_KEY || "okoboji9f8e7d6c5b4a3210fedcba98765432").trim();

const INTERNAL_HOST_RE = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|::1)(:\d+)?$/i;

/**
 * Resolve the real public origin following Manus gateway header contracts:
 * 1) Explicit SITE_URL / PUBLIC_ORIGIN env var
 * 2) Published gateway X-Original-Host
 * 3) Cloud Preview X-Forwarded-Host
 * Never emits loopback/internal hosts as canonical origins.
 */
export function resolvePublicOrigin(req: Request): string | null {
  const configured = (process.env.SITE_URL || process.env.PUBLIC_ORIGIN || "").trim();
  if (configured) {
    try {
      const u = new URL(configured);
      if (!INTERNAL_HOST_RE.test(u.host)) {
        return u.origin;
      }
    } catch {
      /* ignore invalid env */
    }
  }

  const readHeader = (name: string): string | undefined => {
    if (typeof req.header === "function") return req.header(name);
    const raw = req.headers?.[name.toLowerCase()];
    return Array.isArray(raw) ? raw[0] : raw;
  };

  const origHostRaw = readHeader("x-original-host");
  if (origHostRaw && !origHostRaw.includes(",")) {
    const clean = origHostRaw.trim().toLowerCase().replace(/:443$/, "");
    if (clean && !INTERNAL_HOST_RE.test(clean)) {
      const protoHeader = (readHeader("x-forwarded-proto") || "https")
        .split(",")[0]
        .trim()
        .toLowerCase();
      const proto = protoHeader === "http" ? "http" : "https";
      return `${proto}://${clean}`;
    }
  }

  const fwdHostRaw = readHeader("x-forwarded-host");
  if (fwdHostRaw) {
    const clean = fwdHostRaw.split(",")[0].trim().toLowerCase().replace(/:443$/, "");
    if (clean && !INTERNAL_HOST_RE.test(clean)) {
      const protoHeader = (readHeader("x-forwarded-proto") || "https")
        .split(",")[0]
        .trim()
        .toLowerCase();
      const proto = protoHeader === "http" ? "http" : "https";
      return `${proto}://${clean}`;
    }
  }

  const hostRaw = (readHeader("host") || "").split(",")[0].trim().toLowerCase();
  if (hostRaw && !INTERNAL_HOST_RE.test(hostRaw)) {
    const protoHeader = (readHeader("x-forwarded-proto") || "https")
      .split(",")[0]
      .trim()
      .toLowerCase();
    return `${protoHeader === "http" ? "http" : "https"}://${hostRaw}`;
  }

  return null;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function absoluteUrl(origin: string | null, relOrAbs: string): string {
  if (/^https?:\/\//i.test(relOrAbs)) return relOrAbs;
  const normalized = relOrAbs.startsWith("/") ? relOrAbs : `/${relOrAbs}`;
  return origin ? `${origin}${normalized}` : normalized;
}

function isoDate(d: Date | string | null | undefined): string {
  if (!d) return new Date().toISOString().slice(0, 10);
  const dt = d instanceof Date ? d : new Date(d);
  return Number.isNaN(dt.getTime()) ? new Date().toISOString().slice(0, 10) : dt.toISOString().slice(0, 10);
}

function priceValidUntilDate(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

function schemaAvailability(stockStatus: string): string {
  switch (stockStatus) {
    case "in_stock":
      return "https://schema.org/InStock";
    case "backorder":
      return "https://schema.org/BackOrder";
    case "quote_only":
      return "https://schema.org/PreOrder";
    default:
      return "https://schema.org/OutOfStock";
  }
}

function merchantAvailability(stockStatus: string): string {
  switch (stockStatus) {
    case "in_stock":
      return "in_stock";
    case "backorder":
    case "quote_only":
      return "backorder";
    default:
      return "out_of_stock";
  }
}

// ============================================================================
// SITEWIDE & PER-ROUTE JSON-LD BUILDERS
// ============================================================================

function buildReturnPolicySchema(returnDays = 7) {
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "IN",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: returnDays,
    returnMethod: "https://schema.org/ReturnByMail",
    returnFees: "https://schema.org/ReturnShippingFees",
  };
}

function buildShippingDetailsSchema(settings?: StoreSettingsConfig) {
  const hMin = settings?.commerce.handlingDaysMin ?? 1;
  const hMax = settings?.commerce.handlingDaysMax ?? 3;
  const tMin = settings?.commerce.transitDaysMin ?? 3;
  const tMax = settings?.commerce.transitDaysMax ?? 7;
  return {
    "@type": "OfferShippingDetails",
    shippingDestination: {
      "@type": "DefinedRegion",
      addressCountry: "IN",
    },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      handlingTime: {
        "@type": "QuantitativeValue",
        minValue: hMin,
        maxValue: hMax,
        unitCode: "DAY",
      },
      transitTime: {
        "@type": "QuantitativeValue",
        minValue: tMin,
        maxValue: tMax,
        unitCode: "DAY",
      },
    },
  };
}

function buildSitewideSchemas(origin: string | null, settings?: StoreSettingsConfig) {
  const siteUrl = origin || "/";
  const orgId = `${origin || ""}#organization`;
  const logoUrl = absoluteUrl(origin, OKOBOJI_BRAND.logoPath);
  const brandName = settings?.general.storeName || OKOBOJI_BRAND.name;
  const phone = settings?.contact.whatsappNumber
    ? `+91-${settings.contact.whatsappNumber.replace(/^\+?91/, "")}`
    : OKOBOJI_BRAND.phoneE164;
  const mapUrl = settings?.contact.showroomMapUrl || OKOBOJI_BRAND.showroomMapUrl;
  const returnDays = settings?.commerce.returnWindowDays ?? 7;

  const organization = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": orgId,
    name: brandName,
    legalName: OKOBOJI_BRAND.legalName,
    url: siteUrl,
    logo: {
      "@type": "ImageObject",
      url: logoUrl,
    },
    description: OKOBOJI_BRAND.description,
    sameAs: [...OKOBOJI_BRAND.sameAs],
    contactPoint: [
      {
        "@type": "ContactPoint",
        telephone: phone,
        contactType: "sales",
        areaServed: "IN",
        availableLanguage: ["English", "Hindi"],
      },
    ],
    hasMerchantReturnPolicy: buildReturnPolicySchema(returnDays),
  };

  const localBusiness = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${origin || ""}#showroom`,
    name: `${brandName} Showroom`,
    url: siteUrl,
    image: logoUrl,
    telephone: phone,
    priceRange: "₹₹–₹₹₹₹",
    hasMap: mapUrl,
    areaServed: "IN",
    description:
      "Commercial print-finishing machinery showroom offering live demonstrations on hydraulic paper cutters, perfect binders, digital creasers, and thermal roll laminators.",
  };

  const webSite = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${origin || ""}#website`,
    name: brandName,
    url: siteUrl,
    publisher: { "@id": orgId },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${origin || ""}/search?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };

  return [organization, localBusiness, webSite];
}

function buildBreadcrumbSchema(
  origin: string | null,
  items: Array<{ name: string; path: string }>
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: absoluteUrl(origin, item.path),
    })),
  };
}

function buildProductSchemas(
  product: Product,
  origin: string | null,
  settings?: StoreSettingsConfig
) {
  const procDef = ALL_PROCESSES.find(p => p.slug === product.primaryProcess);
  const action = resolveBuyAction(product);
  const productUrl = absoluteUrl(origin, `/product/${product.slug}`);
  const images = (product.imagesJson ?? [])
    .filter(Boolean)
    .map(img => absoluteUrl(origin, img));
  if (images.length === 0) {
    images.push(absoluteUrl(origin, OKOBOJI_BRAND.logoPath));
  }

  const additionalProperty = [
    ...(product.workingWidthMm
      ? [{ "@type": "PropertyValue", name: "Working Width", value: `${product.workingWidthMm} mm` }]
      : []),
    ...(product.driveType
      ? [{ "@type": "PropertyValue", name: "Drive Type", value: product.driveType }]
      : []),
    ...(product.maxThickness
      ? [{ "@type": "PropertyValue", name: "Max Thickness / Capacity", value: product.maxThickness }]
      : []),
    ...(product.sheetSize
      ? [{ "@type": "PropertyValue", name: "Sheet Format", value: product.sheetSize }]
      : []),
    ...(product.powerSpec
      ? [{ "@type": "PropertyValue", name: "Power / Voltage", value: product.powerSpec }]
      : []),
    ...(product.footprintMm
      ? [{ "@type": "PropertyValue", name: "Machine Footprint", value: product.footprintMm }]
      : []),
    ...(product.specsJson ?? []).slice(0, 12).map(s => ({
      "@type": "PropertyValue",
      name: s.label,
      value: s.value,
    })),
  ];

  const offer: Record<string, unknown> = {
    "@type": "Offer",
    url: productUrl,
    priceCurrency: "INR",
    availability: schemaAvailability(product.stockStatus),
    priceValidUntil: priceValidUntilDate(),
    itemCondition: "https://schema.org/NewCondition",
    seller: {
      "@type": "Organization",
      name: settings?.general.storeName || OKOBOJI_BRAND.name,
    },
    shippingDetails: buildShippingDetailsSchema(settings),
    hasMerchantReturnPolicy: buildReturnPolicySchema(settings?.commerce.returnWindowDays ?? 7),
  };

  if (action.displayPrice && action.displayPrice > 0) {
    offer.price = String(action.displayPrice);
  }

  const productSchema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: buildProductGeoSummary(product),
    sku: product.sku || `OKB-${product.wpId}`,
    mpn: product.modelName || product.sku || `OKB-${product.wpId}`,
    brand: {
      "@type": "Brand",
      name: product.brand || "Okoboji",
    },
    category: product.categoryPath,
    image: images,
    url: productUrl,
    offers: offer,
    additionalProperty,
  };

  if (product.weightKg) {
    productSchema.weight = {
      "@type": "QuantitativeValue",
      value: product.weightKg,
    };
  }
  if (product.lengthCm) {
    productSchema.depth = { "@type": "QuantitativeValue", value: product.lengthCm, unitCode: "CMT" };
  }
  if (product.widthCm) {
    productSchema.width = { "@type": "QuantitativeValue", value: product.widthCm, unitCode: "CMT" };
  }
  if (product.heightCm) {
    productSchema.height = { "@type": "QuantitativeValue", value: product.heightCm, unitCode: "CMT" };
  }
  if (product.sheetSize) {
    productSchema.size = product.sheetSize;
  }

  const faqs = buildProductFaqs(product);
  const faqSchema =
    faqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map(f => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: {
              "@type": "Answer",
              text: f.a,
            },
          })),
        }
      : null;

  const breadcrumbs = buildBreadcrumbSchema(origin, [
    { name: "Home", path: "/" },
    { name: procDef?.label || "Catalog", path: procDef ? `/category/${procDef.slug}` : "/catalog" },
    { name: product.name, path: `/product/${product.slug}` },
  ]);

  return [productSchema, breadcrumbs, ...(faqSchema ? [faqSchema] : [])];
}

// ============================================================================
// PER-ROUTE SSR HTML & HEAD METADATA RENDERER
// ============================================================================

interface SeoRenderResult {
  status: number;
  title: string;
  description: string;
  keywords: string[];
  canonicalPath: string | null;
  robots: string;
  ogType: "website" | "product" | "article";
  ogImage: string;
  jsonLd: unknown[];
  ssrBodyHtml: string;
}

function renderNavLinksHtml(): string {
  const procLinks = ALL_PROCESSES.map(
    p => `<a href="/category/${escapeHtml(p.slug)}">${escapeHtml(p.label)}</a>`
  ).join(" · ");
  return `<header><nav aria-label="Primary"><a href="/">Okoboji Paper Studio</a> · <a href="/catalog">All Machines</a> · ${procLinks} · <a href="/guides">Buying Guides</a> · <a href="/about">About</a> · <a href="/support">Support</a> · <a href="/quote">Request Quote</a> · <a href="/search">Search</a></nav></header>`;
}

function renderFooterLinksHtml(): string {
  return `<footer><nav aria-label="Policies"><a href="/policies/shipping">Shipping Policy</a> · <a href="/policies/returns">Returns & Service</a> · <a href="/policies/privacy">Privacy Policy</a> · <a href="/policies/terms">Terms of Sale</a> · <a href="/llms.txt">LLMs Directory</a> · <a href="/sitemap.xml">XML Sitemap</a></nav></footer>`;
}

async function resolveRouteSeo(req: Request, origin: string | null): Promise<SeoRenderResult> {
  const settings = await getStoreSettings();
  const parsedUrl = new URL(req.originalUrl || req.url || "/", "http://okoboji.local");
  const pathname = parsedUrl.pathname || "/";
  const query = req.query as Record<string, unknown>;
  const hasFilterOrSearchParams = Boolean(
    query.q ||
      query.sort ||
      query.minPrice ||
      query.maxPrice ||
      query.minWidth ||
      query.maxWidth ||
      query.drive ||
      query.availability ||
      query.job ||
      (query.page && Number(query.page) > 1)
  );

  const defaultOgImage = absoluteUrl(origin, "/images/featured/cutting-520h.png");
  const sitewide = buildSitewideSchemas(origin, settings);

  // 1. HOME PAGE
  if (pathname === "/") {
    const home = await getHomepageData();
    const curatedHtml = home.curatedMachines
      .map(p => {
        const price = formatInr(p.salePriceInr ?? p.regularPriceInr);
        return `<li><a href="/product/${escapeHtml(p.slug)}">${escapeHtml(p.name)}</a> — ${escapeHtml(price)} (${escapeHtml(p.categoryPath)})</li>`;
      })
      .join("");
    const panelsHtml = home.categoryPanels
      .map(
        c =>
          `<li><a href="/category/${escapeHtml(c.slug)}">${escapeHtml(c.label)} (${c.count} machines)</a>: ${escapeHtml(c.description)}</li>`
      )
      .join("");
    const guidesHtml = EDITORIAL_GUIDES.map(
      g => `<li><a href="/guides/${escapeHtml(g.slug)}">${escapeHtml(g.title)}</a> — ${escapeHtml(g.directAnswer)}</li>`
    ).join("");

    const itemList = {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Curated Okoboji Print-Finishing Machines",
      numberOfItems: home.curatedMachines.length,
      itemListElement: home.curatedMachines.map((p, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: absoluteUrl(origin, `/product/${p.slug}`),
        name: p.name,
      })),
    };

    return {
      status: 200,
      title: "Okoboji Paper Studio — Print-Finishing Machinery",
      description:
        "Explore 224 verified Okoboji commercial print-finishing machines: hydraulic paper cutters, perfect book binders, digital creasers, and thermal roll laminators.",
      keywords: [
        "okoboji paper studio",
        "hydraulic paper cutter",
        "perfect book binder",
        "digital creasing machine",
        "thermal roll laminator",
        "print finishing machinery",
      ],
      canonicalPath: "/",
      robots: "index, follow, max-snippet:-1, max-image-preview:large",
      ogType: "website",
      ogImage: defaultOgImage,
      jsonLd: [...sitewide, itemList],
      ssrBodyHtml: `${renderNavLinksHtml()}<main><h1>Okoboji Paper Studio — Precision Print-Finishing Machinery</h1><p>${escapeHtml(OKOBOJI_BRAND.description)}</p><section><h2>Core Machine Categories</h2><ul>${panelsHtml}</ul></section><section><h2>Curated Print-Finishing Machines</h2><ul>${curatedHtml}</ul></section><section><h2>Technical Buying Guides</h2><ul>${guidesHtml}</ul></section></main>${renderFooterLinksHtml()}`,
    };
  }

  // 2. PRODUCT DETAIL PAGE: /product/:slug
  const productMatch = pathname.match(/^\/product\/([^/]+)$/);
  if (productMatch) {
    const slug = decodeURIComponent(productMatch[1]);
    const detail = await getProductBySlug(slug);
    if (!detail) {
      return buildNotFoundSeo(pathname, origin, sitewide);
    }
    const { product, related } = detail;
    const action = resolveBuyAction(product);
    const geoSummary = buildProductGeoSummary(product);
    const faqs = buildProductFaqs(product);
    const specsRows = [
      product.workingWidthMm
        ? `<tr><th>Working Width</th><td>${product.workingWidthMm} mm</td></tr>`
        : "",
      product.driveType ? `<tr><th>Drive Type</th><td>${escapeHtml(product.driveType)}</td></tr>` : "",
      product.maxThickness
        ? `<tr><th>Max Capacity</th><td>${escapeHtml(product.maxThickness)}</td></tr>`
        : "",
      product.sheetSize ? `<tr><th>Sheet Format</th><td>${escapeHtml(product.sheetSize)}</td></tr>` : "",
      product.powerSpec ? `<tr><th>Power</th><td>${escapeHtml(product.powerSpec)}</td></tr>` : "",
      product.footprintMm
        ? `<tr><th>Footprint</th><td>${escapeHtml(product.footprintMm)}</td></tr>`
        : "",
      ...(product.specsJson ?? []).map(
        s => `<tr><th>${escapeHtml(s.label)}</th><td>${escapeHtml(s.value)}</td></tr>`
      ),
    ]
      .filter(Boolean)
      .join("");

    const faqsHtml = faqs
      .map(f => `<div><h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p></div>`)
      .join("");
    const relatedHtml = related
      .map(r => `<li><a href="/product/${escapeHtml(r.slug)}">${escapeHtml(r.name)}</a></li>`)
      .join("");

    const rawTitle = `${product.name} | Okoboji`;
    const metaTitle = truncateText(rawTitle, 58);
    const metaDesc = truncateText(geoSummary, 156);
    const primaryImg = product.imagesJson?.[0]
      ? absoluteUrl(origin, product.imagesJson[0])
      : defaultOgImage;

    return {
      status: 200,
      title: metaTitle,
      description: metaDesc,
      keywords: [
        product.name,
        product.brand,
        product.primaryProcess,
        product.sku || "okoboji",
        "print finishing machinery",
      ].filter(Boolean),
      canonicalPath: `/product/${product.slug}`,
      robots: "index, follow, max-snippet:-1, max-image-preview:large",
      ogType: "product",
      ogImage: primaryImg,
      jsonLd: [...sitewide, ...buildProductSchemas(product, origin, settings)],
      ssrBodyHtml: `${renderNavLinksHtml()}<main><article><h1>${escapeHtml(truncateText(product.name, 78))}</h1><p data-geo-snippet="true">${escapeHtml(geoSummary)}</p><p><strong>Price:</strong> ${escapeHtml(formatInr(action.displayPrice))} · <strong>Availability:</strong> ${escapeHtml(product.stockStatus.replace("_", " "))}${product.sku ? ` · <strong>SKU:</strong> ${escapeHtml(product.sku)}` : ""}</p><section><h2>Technical Specifications</h2><table><tbody>${specsRows}</tbody></table></section>${product.description ? `<section><h2>Machine Overview</h2><p>${escapeHtml(product.description.slice(0, 1800))}</p></section>` : ""}<section><h2>Frequently Asked Questions</h2>${faqsHtml}</section>${relatedHtml ? `<section><h2>Related Machines</h2><ul>${relatedHtml}</ul></section>` : ""}</article></main>${renderFooterLinksHtml()}`,
    };
  }

  // 3. CATEGORY COLLECTION PAGE: /category/:slug
  const catMatch = pathname.match(/^\/category\/([^/]+)$/);
  if (catMatch) {
    const slug = decodeURIComponent(catMatch[1]);
    const procDef = ALL_PROCESSES.find(p => p.slug === slug);
    if (!procDef) {
      return buildNotFoundSeo(pathname, origin, sitewide);
    }

    const catData = await queryCatalog({ process: procDef.slug, page: 1, pageSize: 48 });
    const geoSummary = buildCategoryGeoSummary(
      procDef,
      catData.total,
      catData.facets.priceRange,
      catData.facets.widthRange
    );
    const faqs = buildCategoryFaqs(procDef, catData.total);

    const collectionSchema = {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `${procDef.label} Machines — Okoboji Paper Studio`,
      description: geoSummary,
      url: absoluteUrl(origin, `/category/${procDef.slug}`),
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: catData.total,
        itemListElement: catData.items.slice(0, 24).map((p, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          url: absoluteUrl(origin, `/product/${p.slug}`),
          name: p.name,
        })),
      },
    };
    const faqSchema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map(f => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    };
    const breadcrumbs = buildBreadcrumbSchema(origin, [
      { name: "Home", path: "/" },
      { name: "Catalog", path: "/catalog" },
      { name: procDef.label, path: `/category/${procDef.slug}` },
    ]);

    const itemsHtml = catData.items
      .map(
        p =>
          `<li><a href="/product/${escapeHtml(p.slug)}">${escapeHtml(p.name)}</a> — ${escapeHtml(formatInr(p.salePriceInr ?? p.regularPriceInr))}${p.workingWidthMm ? ` · ${p.workingWidthMm} mm` : ""}</li>`
      )
      .join("");
    const faqsHtml = faqs
      .map(f => `<div><h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p></div>`)
      .join("");

    const ogImg = procDef.featuredLocalPng
      ? absoluteUrl(origin, procDef.featuredLocalPng)
      : defaultOgImage;

    return {
      status: 200,
      title: truncateText(`${procDef.label} Machines (${catData.total}) | Okoboji`, 58),
      description: truncateText(geoSummary, 156),
      keywords: [procDef.label, procDef.shortLabel, "okoboji", "print finishing machines", "india"],
      canonicalPath: `/category/${procDef.slug}`,
      robots: hasFilterOrSearchParams
        ? "noindex, follow"
        : "index, follow, max-snippet:-1, max-image-preview:large",
      ogType: "website",
      ogImage: ogImg,
      jsonLd: [...sitewide, collectionSchema, breadcrumbs, faqSchema],
      ssrBodyHtml: `${renderNavLinksHtml()}<main><h1>${escapeHtml(procDef.label)} Machines</h1><p data-geo-snippet="true">${escapeHtml(geoSummary)}</p><section><h2>Verified ${escapeHtml(procDef.label)} Equipment (${catData.total})</h2><ul>${itemsHtml}</ul></section><section><h2>Frequently Asked Questions</h2>${faqsHtml}</section></main>${renderFooterLinksHtml()}`,
    };
  }

  // 4. FULL CATALOG PAGE: /catalog
  if (pathname === "/catalog") {
    const catData = await queryCatalog({ page: 1, pageSize: 48 });
    const desc =
      "Browse all 224 verified Okoboji commercial print-finishing machines with working-width, drive-type, and INR price filters.";
    const collectionSchema = {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "All Print-Finishing Machines — Okoboji Paper Studio",
      description: desc,
      url: absoluteUrl(origin, "/catalog"),
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: catData.total,
        itemListElement: catData.items.slice(0, 24).map((p, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          url: absoluteUrl(origin, `/product/${p.slug}`),
          name: p.name,
        })),
      },
    };
    const breadcrumbs = buildBreadcrumbSchema(origin, [
      { name: "Home", path: "/" },
      { name: "All Machines", path: "/catalog" },
    ]);
    const itemsHtml = catData.items
      .map(
        p =>
          `<li><a href="/product/${escapeHtml(p.slug)}">${escapeHtml(p.name)}</a> — ${escapeHtml(formatInr(p.salePriceInr ?? p.regularPriceInr))}</li>`
      )
      .join("");

    return {
      status: 200,
      title: "Commercial Print-Finishing Catalog | Okoboji",
      description: desc,
      keywords: [
        "print finishing catalog",
        "paper cutters",
        "book binders",
        "creasing machines",
        "laminators",
      ],
      canonicalPath: "/catalog",
      robots: hasFilterOrSearchParams
        ? "noindex, follow"
        : "index, follow, max-snippet:-1, max-image-preview:large",
      ogType: "website",
      ogImage: defaultOgImage,
      jsonLd: [...sitewide, collectionSchema, breadcrumbs],
      ssrBodyHtml: `${renderNavLinksHtml()}<main><h1>All Print-Finishing Machines (${catData.total})</h1><p>${escapeHtml(desc)}</p><ul>${itemsHtml}</ul></main>${renderFooterLinksHtml()}`,
    };
  }

  // 5. GUIDES INDEX & DETAIL: /guides and /guides/:slug
  if (pathname === "/guides") {
    const desc =
      "Technical print-finishing guides by Okoboji engineers: paper cutter sizing, GSM cardstock vs text paper, creasing without cracking, binding, and lamination.";
    const breadcrumbs = buildBreadcrumbSchema(origin, [
      { name: "Home", path: "/" },
      { name: "Buying Guides", path: "/guides" },
    ]);
    const listSchema = {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Print-Finishing & Paper Guides — Okoboji Paper Studio",
      description: desc,
      url: absoluteUrl(origin, "/guides"),
      mainEntity: {
        "@type": "ItemList",
        itemListElement: EDITORIAL_GUIDES.map((g, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          url: absoluteUrl(origin, `/guides/${g.slug}`),
          name: g.title,
        })),
      },
    };
    const guidesHtml = EDITORIAL_GUIDES.map(
      g =>
        `<article><h2><a href="/guides/${escapeHtml(g.slug)}">${escapeHtml(g.title)}</a></h2><p>${escapeHtml(g.directAnswer)}</p></article>`
    ).join("");

    return {
      status: 200,
      title: "Paper & Print-Finishing Buying Guides | Okoboji",
      description: desc,
      keywords: [
        "paper weight gsm guide",
        "cardstock vs text paper",
        "paper cutter sizing",
        "perfect binding guide",
        "lamination guide",
      ],
      canonicalPath: "/guides",
      robots: "index, follow, max-snippet:-1, max-image-preview:large",
      ogType: "website",
      ogImage: defaultOgImage,
      jsonLd: [...sitewide, listSchema, breadcrumbs],
      ssrBodyHtml: `${renderNavLinksHtml()}<main><h1>Paper & Print-Finishing Technical Guides</h1><p>${escapeHtml(desc)}</p>${guidesHtml}</main>${renderFooterLinksHtml()}`,
    };
  }

  const guideMatch = pathname.match(/^\/guides\/([^/]+)$/);
  if (guideMatch) {
    const guide = getGuideBySlug(decodeURIComponent(guideMatch[1]));
    if (!guide) return buildNotFoundSeo(pathname, origin, sitewide);

    const guideUrl = absoluteUrl(origin, `/guides/${guide.slug}`);
    const articleSchema = {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: guide.title,
      description: guide.metaDescription,
      datePublished: guide.datePublished,
      dateModified: guide.dateModified,
      author: {
        "@type": "Organization",
        name: guide.author,
      },
      publisher: {
        "@type": "Organization",
        name: OKOBOJI_BRAND.name,
        logo: {
          "@type": "ImageObject",
          url: absoluteUrl(origin, OKOBOJI_BRAND.logoPath),
        },
      },
      mainEntityOfPage: guideUrl,
      image: defaultOgImage,
    };
    const howToSchema = {
      "@context": "https://schema.org",
      "@type": "HowTo",
      name: guide.title,
      description: guide.directAnswer,
      step: guide.howToSteps.map((s, idx) => ({
        "@type": "HowToStep",
        position: idx + 1,
        name: s.name,
        text: s.text,
      })),
    };
    const faqSchema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: guide.faqs.map(f => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    };
    const breadcrumbs = buildBreadcrumbSchema(origin, [
      { name: "Home", path: "/" },
      { name: "Buying Guides", path: "/guides" },
      { name: guide.title, path: `/guides/${guide.slug}` },
    ]);

    const sectionsHtml = guide.sections
      .map(s => `<section><h2>${escapeHtml(s.heading)}</h2><p>${escapeHtml(s.body)}</p></section>`)
      .join("");
    const tableHeaders = guide.comparisonTable.headers
      .map(h => `<th>${escapeHtml(h)}</th>`)
      .join("");
    const tableRows = guide.comparisonTable.rows
      .map(row => `<tr>${row.map(c => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`)
      .join("");
    const faqsHtml = guide.faqs
      .map(f => `<div><h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p></div>`)
      .join("");

    return {
      status: 200,
      title: truncateText(guide.metaTitle, 58),
      description: truncateText(guide.metaDescription, 156),
      keywords: guide.keywords,
      canonicalPath: `/guides/${guide.slug}`,
      robots: "index, follow, max-snippet:-1, max-image-preview:large",
      ogType: "article",
      ogImage: defaultOgImage,
      jsonLd: [...sitewide, articleSchema, howToSchema, faqSchema, breadcrumbs],
      ssrBodyHtml: `${renderNavLinksHtml()}<main><article><h1>${escapeHtml(truncateText(guide.title, 78))}</h1><p>By ${escapeHtml(guide.author)} · Updated ${escapeHtml(guide.dateModified)}</p><p data-geo-snippet="true">${escapeHtml(guide.directAnswer)}</p><table><caption>${escapeHtml(guide.comparisonTable.caption)}</caption><thead><tr>${tableHeaders}</tr></thead><tbody>${tableRows}</tbody></table>${sectionsHtml}<section><h2>Frequently Asked Questions</h2>${faqsHtml}</section></article></main>${renderFooterLinksHtml()}`,
    };
  }

  // 6. POLICY PAGES: /policies/:slug
  const policyMatch = pathname.match(/^\/policies\/([^/]+)$/);
  if (policyMatch) {
    const policy = getPolicyBySlug(decodeURIComponent(policyMatch[1]));
    if (!policy) return buildNotFoundSeo(pathname, origin, sitewide);

    const breadcrumbs = buildBreadcrumbSchema(origin, [
      { name: "Home", path: "/" },
      { name: policy.title, path: `/policies/${policy.slug}` },
    ]);
    const sectionsHtml = policy.sections
      .map(s => `<section><h2>${escapeHtml(s.heading)}</h2><p>${escapeHtml(s.body)}</p></section>`)
      .join("");

    return {
      status: 200,
      title: truncateText(policy.metaTitle, 58),
      description: truncateText(policy.metaDescription, 156),
      keywords: ["okoboji policy", policy.slug, "print finishing machinery", "commercial freight"],
      canonicalPath: `/policies/${policy.slug}`,
      robots: "index, follow",
      ogType: "website",
      ogImage: defaultOgImage,
      jsonLd: [...sitewide, breadcrumbs],
      ssrBodyHtml: `${renderNavLinksHtml()}<main><article><h1>${escapeHtml(policy.title)}</h1><p data-geo-snippet="true">${escapeHtml(policy.directAnswer)}</p>${sectionsHtml}</article></main>${renderFooterLinksHtml()}`,
    };
  }

  // 7. ABOUT PAGE: /about
  if (pathname === "/about") {
    const desc =
      "Learn about Okoboji Paper Studio: 224 verified commercial print-finishing machines, showroom live demos, technical engineering support, and pan-India dispatch.";
    const breadcrumbs = buildBreadcrumbSchema(origin, [
      { name: "Home", path: "/" },
      { name: "About Okoboji", path: "/about" },
    ]);
    return {
      status: 200,
      title: "About Okoboji Paper Studio — Finishing Experts",
      description: desc,
      keywords: [
        "about okoboji paper studio",
        "print finishing showroom",
        "commercial machinery specialists",
        "live machine demos",
      ],
      canonicalPath: "/about",
      robots: "index, follow, max-snippet:-1",
      ogType: "website",
      ogImage: defaultOgImage,
      jsonLd: [...sitewide, breadcrumbs],
      ssrBodyHtml: `${renderNavLinksHtml()}<main><article><h1>About Okoboji Paper Studio</h1><p data-geo-snippet="true">${escapeHtml(OKOBOJI_BRAND.description)}</p><section><h2>Verified Showroom Demonstrations</h2><p>${escapeHtml(OKOBOJI_BRAND.foundedNote)} Contact our engineering desk on WhatsApp ${escapeHtml(OKOBOJI_BRAND.phoneDisplay)}.</p></section></article></main>${renderFooterLinksHtml()}`,
    };
  }

  // 8. SUPPORT & QUOTE PAGES (indexable)
  if (pathname === "/support") {
    const desc =
      "Book a live WhatsApp video demo (+91 76765 27700), visit the Okoboji showroom, or contact our technicians for spare blades, dies, and machinery service.";
    const breadcrumbs = buildBreadcrumbSchema(origin, [
      { name: "Home", path: "/" },
      { name: "Support & Showroom", path: "/support" },
    ]);
    return {
      status: 200,
      title: "Showroom, Live Demos & Technical Support | Okoboji",
      description: desc,
      keywords: ["okoboji support", "live video demo", "showroom", "spare blades", "machinery service"],
      canonicalPath: "/support",
      robots: "index, follow",
      ogType: "website",
      ogImage: defaultOgImage,
      jsonLd: [...sitewide, breadcrumbs],
      ssrBodyHtml: `${renderNavLinksHtml()}<main><h1>Support & Live Machine Demonstrations</h1><p>${escapeHtml(desc)}</p></main>${renderFooterLinksHtml()}`,
    };
  }

  if (pathname === "/quote") {
    const desc =
      "Request a formal INR quotation, GST invoice estimate, or custom model sourcing from Okoboji Paper Studio for commercial print-finishing machinery.";
    const breadcrumbs = buildBreadcrumbSchema(origin, [
      { name: "Home", path: "/" },
      { name: "Request a Quote", path: "/quote" },
    ]);
    return {
      status: 200,
      title: "Request Commercial Quote or Sourcing | Okoboji",
      description: desc,
      keywords: ["machinery quote", "print equipment pricing", "okoboji quote", "custom sourcing"],
      canonicalPath: "/quote",
      robots: "index, follow",
      ogType: "website",
      ogImage: defaultOgImage,
      jsonLd: [...sitewide, breadcrumbs],
      ssrBodyHtml: `${renderNavLinksHtml()}<main><h1>Request a Commercial Quote or Model Sourcing</h1><p>${escapeHtml(desc)}</p></main>${renderFooterLinksHtml()}`,
    };
  }

  // 9. UTILITY & PRIVATE PAGES (NOINDEX!)
  const noindexRoutes: Record<string, { title: string; desc: string; robots: string }> = {
    "/search": {
      title: "Search Catalog, Guides & FAQs | Okoboji",
      desc: "Instant typo-tolerant search across 224 Okoboji machines, process categories, technical buying guides, and FAQs.",
      robots: "noindex, follow",
    },
    "/compare": {
      title: "Compare Machine Specifications | Okoboji",
      desc: "Compare up to three Okoboji print-finishing machines side by side by working width, drive type, and INR pricing.",
      robots: "noindex, follow",
    },
    "/saved": {
      title: "Saved Machines Shortlist | Okoboji",
      desc: "Your bookmarked Okoboji print-finishing machines synced across devices.",
      robots: "noindex, follow",
    },
    "/cart": {
      title: "Shopping Cart | Okoboji Paper Studio",
      desc: "Review in-stock machines selected for sandbox checkout.",
      robots: "noindex, nofollow",
    },
    "/checkout": {
      title: "Sandbox Checkout | Okoboji Paper Studio",
      desc: "Complete your sandbox reservation order with Okoboji Paper Studio.",
      robots: "noindex, nofollow",
    },
    "/account": {
      title: "Account, Orders & Quote History | Okoboji",
      desc: "Manage saved machines, order history, and submitted quotation requests.",
      robots: "noindex, nofollow",
    },
    "/deployment": {
      title: "Self-Hosted VPS Deployment Guide | Okoboji",
      desc: "Technical guide for self-hosting Okoboji Paper Studio on Ubuntu VPS.",
      robots: "noindex, follow",
    },
    "/seo-insights": {
      title: "SEO, GEO & Site Search Analytics | Okoboji",
      desc: "Internal SEO health, top site searches, zero-result search gaps, feeds, and IndexNow diagnostics.",
      robots: "noindex, nofollow",
    },
  };

  if (noindexRoutes[pathname]) {
    const info = noindexRoutes[pathname];
    return {
      status: 200,
      title: info.title,
      description: info.desc,
      keywords: ["okoboji", "print finishing", "machinery"],
      canonicalPath: null,
      robots: info.robots,
      ogType: "website",
      ogImage: defaultOgImage,
      jsonLd: [],
      ssrBodyHtml: `${renderNavLinksHtml()}<main><h1>${escapeHtml(info.title)}</h1><p>${escapeHtml(info.desc)}</p></main>${renderFooterLinksHtml()}`,
    };
  }

  // 9b. ADMIN BACKEND CONSOLE ROUTES (STRICT NOINDEX, HTTP 200 FOR SPA)
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return {
      status: 200,
      title: `Admin Console | ${settings.general.storeName}`,
      description:
        "Internal operations backend for Okoboji Paper Studio inventory, orders, B2B quotes, SEO, and store settings.",
      keywords: ["admin", "okoboji"],
      canonicalPath: null,
      robots: "noindex, nofollow",
      ogType: "website",
      ogImage: defaultOgImage,
      jsonLd: [],
      ssrBodyHtml: `<main><h1>Okoboji Operations Console</h1><p>Administrator sign-in required.</p></main>`,
    };
  }

  // 10. REAL HTTP 404 FOR UNKNOWN ROUTES (NO SOFT 404s!)
  return buildNotFoundSeo(pathname, origin, sitewide);
}

function buildNotFoundSeo(
  pathname: string,
  origin: string | null,
  _sitewide: unknown[]
): SeoRenderResult {
  return {
    status: 404,
    title: "Page Not Found (404) | Okoboji Paper Studio",
    description: "The requested page or machine model could not be found in the Okoboji Paper Studio catalog.",
    keywords: ["404", "not found", "okoboji"],
    canonicalPath: null,
    robots: "noindex, nofollow",
    ogType: "website",
    ogImage: absoluteUrl(origin, OKOBOJI_BRAND.logoPath),
    jsonLd: [],
    ssrBodyHtml: `${renderNavLinksHtml()}<main><h1>Page Not Found (404)</h1><p>We could not find "${escapeHtml(pathname)}" in the Okoboji catalog. <a href="/catalog">Browse all machines</a> or <a href="/search">search the catalog</a>.</p></main>${renderFooterLinksHtml()}`,
  };
}

/**
 * Inject per-route SEO head tags, JSON-LD scripts, and crawler-visible SSR body HTML
 * into the Vite HTML template before returning the HTTP response.
 */
export async function renderSeoHtml(
  req: Request,
  templateHtml: string
): Promise<{ status: number; html: string }> {
  const settings = await getStoreSettings();
  const configuredOverride = settings.seo.siteUrlOverride?.trim();
  let origin = resolvePublicOrigin(req);
  if (!origin && configuredOverride) {
    try {
      origin = new URL(configuredOverride).origin;
    } catch {
      /* ignore invalid override */
    }
  }
  const seo = await resolveRouteSeo(req, origin);
  const gscTag = settings.seo.searchConsoleVerification?.trim()
    ? `<meta name="google-site-verification" content="${escapeHtml(settings.seo.searchConsoleVerification.trim())}" />`
    : "";

  const canonicalTag =
    seo.canonicalPath && origin
      ? `<link rel="canonical" href="${escapeHtml(`${origin}${seo.canonicalPath}`)}" />`
      : "";
  const ogUrlTag =
    seo.canonicalPath && origin
      ? `<meta property="og:url" content="${escapeHtml(`${origin}${seo.canonicalPath}`)}" />`
      : "";

  const jsonLdScripts = seo.jsonLd
    .map(
      schema =>
        `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script>`
    )
    .join("\n    ");

  const seoHeadBlock = `
    <meta name="robots" content="${escapeHtml(seo.robots)}" />
    <meta name="keywords" content="${escapeHtml(seo.keywords.slice(0, 8).join(", "))}" />
    ${gscTag}
    ${canonicalTag}
    <meta property="og:type" content="${escapeHtml(seo.ogType)}" />
    <meta property="og:site_name" content="${escapeHtml(OKOBOJI_BRAND.name)}" />
    <meta property="og:title" content="${escapeHtml(seo.title)}" />
    <meta property="og:description" content="${escapeHtml(seo.description)}" />
    ${ogUrlTag}
    <meta property="og:image" content="${escapeHtml(seo.ogImage)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(seo.title)}" />
    <meta name="twitter:description" content="${escapeHtml(seo.description)}" />
    <meta name="twitter:image" content="${escapeHtml(seo.ogImage)}" />
    ${jsonLdScripts}
  `.trim();

  let html = templateHtml;

  // Replace existing static <title> and <meta name="description">
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(seo.title)}</title>`);
  html = html.replace(
    /<meta\s+name="description"[\s\S]*?\/>/i,
    `<meta name="description" content="${escapeHtml(seo.description)}" />`
  );

  // Inject SEO head tags right before </head>
  html = html.replace("</head>", `    ${seoHeadBlock}\n  </head>`);

  // Inject semantic crawler-visible SSR content inside <div id="root">
  // React 19 createRoot().render() cleanly replaces this on client mount.
  html = html.replace(
    `<div id="root"></div>`,
    `<div id="root"><div data-ssr-seo="true" class="studio-shell py-8 space-y-4">${seo.ssrBodyHtml}</div></div>`
  );

  return { status: seo.status, html };
}

// ============================================================================
// INDEXNOW PING HELPER
// ============================================================================

export async function pingIndexNow(urls: string[], origin: string | null) {
  if (!origin) {
    return {
      ok: false,
      skipped: true,
      reason: "No public origin configured (set SITE_URL or call via published domain).",
      urlsCount: urls.length,
    };
  }
  const host = new URL(origin).host;
  const fullUrls = urls.map(u => absoluteUrl(origin, u));
  const payload = {
    host,
    key: INDEXNOW_KEY,
    keyLocation: `${origin}/${INDEXNOW_KEY}.txt`,
    urlList: fullUrls.slice(0, 10000),
  };

  try {
    const resp = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    });
    return {
      ok: resp.ok || resp.status === 202,
      status: resp.status,
      urlsCount: payload.urlList.length,
      keyLocation: payload.keyLocation,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "IndexNow request failed",
      urlsCount: payload.urlList.length,
    };
  }
}

// ============================================================================
// REGISTER ALL TECHNICAL SEO, SITEMAP, FEED, GEO & INDEXNOW EXPRESS ROUTES
// ============================================================================

export function registerSeoRoutes(app: Express) {
  // Clean URL normalization: 301 redirect trailing slashes & uppercase page URLs
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const p = req.path;
    if (
      p === "/" ||
      p.startsWith("/api/") ||
      p.startsWith("/assets/") ||
      p.startsWith("/images/") ||
      p.startsWith("/__manus__/") ||
      p.startsWith("/manus-") ||
      p.startsWith("/src/") ||
      p.startsWith("/@") ||
      p.includes(".")
    ) {
      return next();
    }
    const stripped = p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p;
    const lowered = stripped.toLowerCase();
    if (lowered !== p) {
      const qs = req.originalUrl.includes("?")
        ? req.originalUrl.slice(req.originalUrl.indexOf("?"))
        : "";
      return res.redirect(301, `${lowered}${qs}`);
    }
    return next();
  });

  // 1. ROBOTS.TXT (Explicit AI Search Bots BEFORE wildcard; configurable training bot policy)
  app.get("/robots.txt", (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req);
    const allowTraining =
      String(process.env.ROBOTS_TRAINING_BOTS || "disallow").toLowerCase() === "allow";

    const sharedDisallows = [
      "Disallow: /admin",
      "Disallow: /cart",
      "Disallow: /checkout",
      "Disallow: /account",
      "Disallow: /saved",
      "Disallow: /compare",
      "Disallow: /search",
      "Disallow: /seo-insights",
      "Disallow: /deployment",
      "Disallow: /api/",
      "Disallow: /*?q=",
      "Disallow: /*?sort=",
      "Disallow: /*?minPrice=",
      "Disallow: /*?maxPrice=",
      "Disallow: /*?minWidth=",
      "Disallow: /*?maxWidth=",
      "Disallow: /*?drive=",
      "Disallow: /*?availability=",
    ];

    const searchBots = [
      "Googlebot",
      "Bingbot",
      "OAI-SearchBot",
      "Claude-SearchBot",
      "PerplexityBot",
      "ChatGPT-User",
    ];

    const trainingBots = [
      "GPTBot",
      "ClaudeBot",
      "Google-Extended",
      "Applebot-Extended",
      "CCBot",
    ];

    const lines: string[] = [
      "# Okoboji Paper Studio — Technical SEO & AI Search Robots Policy",
      "# Explicit Search & AI-Search Bots (declared BEFORE wildcard)",
      "",
    ];

    for (const bot of searchBots) {
      lines.push(`User-agent: ${bot}`);
      lines.push("Allow: /");
      lines.push(...sharedDisallows);
      lines.push("");
    }

    lines.push(
      `# AI Training Bots (policy: ${allowTraining ? "ALLOW" : "DISALLOW"} — override via ROBOTS_TRAINING_BOTS=allow|disallow)`
    );
    for (const bot of trainingBots) {
      lines.push(`User-agent: ${bot}`);
      lines.push(allowTraining ? "Allow: /" : "Disallow: /");
      lines.push("");
    }

    lines.push("# Default Wildcard Group");
    lines.push("User-agent: *");
    lines.push("Allow: /");
    lines.push(...sharedDisallows);
    lines.push("");

    if (origin) {
      lines.push(`Sitemap: ${origin}/sitemap.xml`);
    } else {
      lines.push("# Sitemap served at /sitemap.xml once public domain is bound");
    }

    res.type("text/plain; charset=utf-8").set("Cache-Control", "public, max-age=3600").send(lines.join("\n"));
  });

  // 2. XML SITEMAP INDEX + CHILD SITEMAPS (auto-updated from live DB)
  app.get("/sitemap.xml", async (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req) || `https://${req.header("host") || "okoboji.example"}`;
    const all = await getAllPublishedProducts();
    const latestProductDate =
      all.length > 0
        ? isoDate(
            all.reduce(
              (max, p) => (new Date(p.updatedAt) > max ? new Date(p.updatedAt) : max),
              new Date(0)
            )
          )
        : isoDate(new Date());

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${escapeXml(`${origin}/sitemap-pages.xml`)}</loc>
    <lastmod>${isoDate(new Date())}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${escapeXml(`${origin}/sitemap-collections.xml`)}</loc>
    <lastmod>${latestProductDate}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${escapeXml(`${origin}/sitemap-products.xml`)}</loc>
    <lastmod>${latestProductDate}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${escapeXml(`${origin}/sitemap-guides.xml`)}</loc>
    <lastmod>${EDITORIAL_GUIDES[0]?.dateModified || isoDate(new Date())}</lastmod>
  </sitemap>
</sitemapindex>`;
    res.type("application/xml; charset=utf-8").set("Cache-Control", "public, max-age=1800").send(xml);
  });

  app.get("/sitemap-pages.xml", (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req) || `https://${req.header("host") || "okoboji.example"}`;
    const today = isoDate(new Date());
    const pages = [
      { path: "/", priority: "1.0", changefreq: "daily" },
      { path: "/about", priority: "0.7", changefreq: "monthly" },
      { path: "/support", priority: "0.8", changefreq: "monthly" },
      { path: "/quote", priority: "0.8", changefreq: "monthly" },
      ...POLICY_PAGES.map(p => ({
        path: `/policies/${p.slug}`,
        priority: "0.4",
        changefreq: "yearly",
      })),
    ];
    const urls = pages
      .map(
        p =>
          `  <url><loc>${escapeXml(`${origin}${p.path}`)}</loc><lastmod>${today}</lastmod><changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`
      )
      .join("\n");
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
    res.type("application/xml; charset=utf-8").set("Cache-Control", "public, max-age=3600").send(xml);
  });

  app.get("/sitemap-collections.xml", (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req) || `https://${req.header("host") || "okoboji.example"}`;
    const today = isoDate(new Date());
    const paths = ["/catalog", ...ALL_PROCESSES.map(p => `/category/${p.slug}`)];
    const urls = paths
      .map(
        p =>
          `  <url><loc>${escapeXml(`${origin}${p}`)}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>`
      )
      .join("\n");
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
    res.type("application/xml; charset=utf-8").set("Cache-Control", "public, max-age=1800").send(xml);
  });

  app.get("/sitemap-guides.xml", (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req) || `https://${req.header("host") || "okoboji.example"}`;
    const urls = [
      `  <url><loc>${escapeXml(`${origin}/guides`)}</loc><lastmod>${EDITORIAL_GUIDES[0]?.dateModified || isoDate(new Date())}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`,
      ...EDITORIAL_GUIDES.map(
        g =>
          `  <url><loc>${escapeXml(`${origin}/guides/${g.slug}`)}</loc><lastmod>${g.dateModified}</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>`
      ),
    ].join("\n");
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
    res.type("application/xml; charset=utf-8").set("Cache-Control", "public, max-age=3600").send(xml);
  });

  app.get("/sitemap-products.xml", async (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req) || `https://${req.header("host") || "okoboji.example"}`;
    const all = await getAllPublishedProducts();
    const urls = all
      .map(p => {
        const img = p.imagesJson?.[0] ? absoluteUrl(origin, p.imagesJson[0]) : null;
        const imgXml = img
          ? `<image:image><image:loc>${escapeXml(img)}</image:loc><image:title>${escapeXml(p.name)}</image:title></image:image>`
          : "";
        return `  <url><loc>${escapeXml(`${origin}/product/${p.slug}`)}</loc><lastmod>${isoDate(p.updatedAt)}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority>${imgXml}</url>`;
      })
      .join("\n");
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>`;
    res.type("application/xml; charset=utf-8").set("Cache-Control", "public, max-age=1800").send(xml);
  });

  // 3. GOOGLE MERCHANT CENTER & BING MERCHANT CENTER FEEDS (Free Listings Ready)
  const buildMerchantXml = async (req: Request, feedTitle: string) => {
    const origin = resolvePublicOrigin(req) || `https://${req.header("host") || "okoboji.example"}`;
    const all = await getAllPublishedProducts();
    const itemsXml = all
      .map(p => {
        const link = `${origin}/product/${p.slug}`;
        const imgs = (p.imagesJson ?? []).map(i => absoluteUrl(origin, i));
        const mainImg = imgs[0] || absoluteUrl(origin, OKOBOJI_BRAND.logoPath);
        const extraImgs = imgs
          .slice(1, 6)
          .map(i => `      <g:additional_image_link>${escapeXml(i)}</g:additional_image_link>`)
          .join("\n");
        const regular = p.regularPriceInr && p.regularPriceInr > 0 ? p.regularPriceInr : p.salePriceInr;
        const hasSale =
          p.regularPriceInr && p.salePriceInr && p.salePriceInr > 0 && p.salePriceInr < p.regularPriceInr;
        const priceTag = regular
          ? `      <g:price>${regular}.00 INR</g:price>`
          : "";
        const saleTag = hasSale ? `      <g:sale_price>${p.salePriceInr}.00 INR</g:sale_price>` : "";

        const highlights = [
          p.workingWidthMm ? `Working Width: ${p.workingWidthMm} mm` : null,
          p.driveType ? `Drive Type: ${p.driveType}` : null,
          p.maxThickness ? `Max Capacity: ${p.maxThickness}` : null,
          ...(p.keyFeaturesJson ?? []).slice(0, 3),
        ]
          .filter((x): x is string => Boolean(x))
          .slice(0, 5)
          .map(h => `      <g:product_highlight>${escapeXml(truncateText(h, 150))}</g:product_highlight>`)
          .join("\n");

        const details = (p.specsJson ?? [])
          .slice(0, 6)
          .map(
            s =>
              `      <g:product_detail><g:section_name>Specifications</g:section_name><g:attribute_name>${escapeXml(s.label)}</g:attribute_name><g:attribute_value>${escapeXml(s.value)}</g:attribute_value></g:product_detail>`
          )
          .join("\n");

        return `    <item>
      <g:id>${escapeXml(p.sku || `OKB-${p.wpId}`)}</g:id>
      <g:item_group_id>${escapeXml(p.primaryProcess)}</g:item_group_id>
      <g:title>${escapeXml(truncateText(p.name, 150))}</g:title>
      <g:description>${escapeXml(truncateText(buildProductGeoSummary(p), 5000))}</g:description>
      <g:link>${escapeXml(link)}</g:link>
      <g:image_link>${escapeXml(mainImg)}</g:image_link>
${extraImgs ? `${extraImgs}\n` : ""}      <g:condition>new</g:condition>
      <g:availability>${merchantAvailability(p.stockStatus)}</g:availability>
${priceTag ? `${priceTag}\n` : ""}${saleTag ? `${saleTag}\n` : ""}      <g:brand>${escapeXml(p.brand || "Okoboji")}</g:brand>
      <g:mpn>${escapeXml(p.modelName || p.sku || `OKB-${p.wpId}`)}</g:mpn>
      <g:identifier_exists>no</g:identifier_exists>
      <g:product_type>${escapeXml(p.categoryPath)}</g:product_type>
      <g:google_product_category>Business &amp; Industrial &gt; Printing &amp; Graphic Arts &gt; Print Finishing Equipment</g:google_product_category>
      <g:material>Heavy-Duty Industrial Steel</g:material>
${p.sheetSize ? `      <g:size>${escapeXml(p.sheetSize)}</g:size>\n` : ""}${p.weightKg ? `      <g:shipping_weight>${escapeXml(p.weightKg)}</g:shipping_weight>\n` : ""}${highlights ? `${highlights}\n` : ""}${details ? `${details}\n` : ""}      <g:shipping><g:country>IN</g:country><g:service>Commercial Crated Freight</g:service></g:shipping>
    </item>`;
      })
      .join("\n");

    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${escapeXml(feedTitle)}</title>
    <link>${escapeXml(origin)}</link>
    <description>${escapeXml(OKOBOJI_BRAND.description)}</description>
${itemsXml}
  </channel>
</rss>`;
  };

  app.get("/feeds/google-merchant.xml", async (req: Request, res: Response) => {
    const xml = await buildMerchantXml(req, "Okoboji Paper Studio — Google Merchant Center Feed");
    res.type("application/xml; charset=utf-8").set("Cache-Control", "public, max-age=1800").send(xml);
  });

  app.get("/feeds/bing-merchant.xml", async (req: Request, res: Response) => {
    const xml = await buildMerchantXml(req, "Okoboji Paper Studio — Bing Merchant Center Feed");
    res.type("application/xml; charset=utf-8").set("Cache-Control", "public, max-age=1800").send(xml);
  });

  app.get("/feeds/bing-merchant.tsv", async (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req) || `https://${req.header("host") || "okoboji.example"}`;
    const all = await getAllPublishedProducts();
    const header = [
      "id",
      "title",
      "link",
      "price",
      "description",
      "image_link",
      "availability",
      "brand",
      "mpn",
      "condition",
      "product_type",
      "item_group_id",
    ].join("\t");
    const rows = all.map(p => {
      const price = p.salePriceInr ?? p.regularPriceInr;
      return [
        p.sku || `OKB-${p.wpId}`,
        truncateText(p.name, 150).replace(/\t/g, " "),
        `${origin}/product/${p.slug}`,
        price ? `${price}.00 INR` : "",
        truncateText(buildProductGeoSummary(p), 1000).replace(/\t/g, " "),
        p.imagesJson?.[0] ? absoluteUrl(origin, p.imagesJson[0]) : absoluteUrl(origin, OKOBOJI_BRAND.logoPath),
        merchantAvailability(p.stockStatus),
        p.brand || "Okoboji",
        p.modelName || p.sku || `OKB-${p.wpId}`,
        "new",
        p.categoryPath.replace(/\t/g, " "),
        p.primaryProcess,
      ].join("\t");
    });
    res
      .type("text/tab-separated-values; charset=utf-8")
      .set("Cache-Control", "public, max-age=1800")
      .send([header, ...rows].join("\n"));
  });

  // 4. /llms.txt & .md MARKDOWN ENDPOINTS FOR AI AGENTS
  app.get("/llms.txt", async (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req) || "";
    const home = await getHomepageData();
    const lines = [
      `# ${OKOBOJI_BRAND.name}`,
      "",
      `> ${OKOBOJI_BRAND.description}`,
      "",
      `- Verified Catalog Size: ${home.totalProducts} commercial print-finishing machines`,
      `- Currency: Indian Rupees (INR)`,
      `- WhatsApp & Live Video Demo Desk: ${OKOBOJI_BRAND.phoneDisplay}`,
      `- Showroom Map: ${OKOBOJI_BRAND.showroomMapUrl}`,
      `- XML Sitemap: ${origin}/sitemap.xml`,
      `- Google Merchant Feed: ${origin}/feeds/google-merchant.xml`,
      `- Bing Merchant Feed: ${origin}/feeds/bing-merchant.xml`,
      `- Markdown Mirror Convention: Append \`.md\` to any \`/product/:slug\`, \`/category/:slug\`, or \`/guides/:slug\` URL.`,
      "",
      "## Core Machine Categories",
      ...ALL_PROCESSES.map(
        p =>
          `- [${p.label}](${origin}/category/${p.slug}) ([Markdown](${origin}/category/${p.slug}.md)): ${p.description}`
      ),
      "",
      "## Curated Featured Machines",
      ...home.curatedMachines.map(
        p =>
          `- [${p.name}](${origin}/product/${p.slug}) ([Markdown](${origin}/product/${p.slug}.md)) — ${formatInr(p.salePriceInr ?? p.regularPriceInr)}`
      ),
      "",
      "## Technical Buying Guides",
      ...EDITORIAL_GUIDES.map(
        g =>
          `- [${g.title}](${origin}/guides/${g.slug}) ([Markdown](${origin}/guides/${g.slug}.md)): ${g.directAnswer}`
      ),
      "",
      "## Store Information & Policies",
      `- [About Okoboji Paper Studio](${origin}/about)`,
      `- [Showroom & Support](${origin}/support)`,
      `- [Request a Commercial Quote](${origin}/quote)`,
      ...POLICY_PAGES.map(p => `- [${p.title}](${origin}/policies/${p.slug})`),
    ];
    res.type("text/plain; charset=utf-8").set("Cache-Control", "public, max-age=3600").send(lines.join("\n"));
  });

  app.get("/product/:slug.md", async (req: Request, res: Response) => {
    const detail = await getProductBySlug(req.params.slug);
    if (!detail) return res.status(404).type("text/plain").send("# 404 Not Found\n");
    const { product, related } = detail;
    const action = resolveBuyAction(product);
    const faqs = buildProductFaqs(product);
    const md = [
      `# ${product.name}`,
      "",
      `> ${buildProductGeoSummary(product)}`,
      "",
      `- **SKU:** ${product.sku || "N/A"}`,
      `- **Model:** ${product.modelName || "N/A"}`,
      `- **Brand:** ${product.brand}`,
      `- **Category:** ${product.categoryPath}`,
      `- **Price:** ${formatInr(action.displayPrice)}`,
      `- **Availability:** ${product.stockStatus.replace("_", " ")}`,
      "",
      "## Technical Specifications",
      "| Specification | Value |",
      "| --- | --- |",
      ...(product.workingWidthMm ? [`| Working Width | ${product.workingWidthMm} mm |`] : []),
      ...(product.driveType ? [`| Drive Type | ${product.driveType} |`] : []),
      ...(product.maxThickness ? [`| Max Capacity | ${product.maxThickness} |`] : []),
      ...(product.sheetSize ? [`| Sheet Format | ${product.sheetSize} |`] : []),
      ...(product.powerSpec ? [`| Power | ${product.powerSpec} |`] : []),
      ...(product.footprintMm ? [`| Footprint | ${product.footprintMm} |`] : []),
      ...(product.specsJson ?? []).map(s => `| ${s.label} | ${s.value} |`),
      "",
      ...(product.description ? ["## Overview", product.description.slice(0, 2000), ""] : []),
      "## Frequently Asked Questions",
      ...faqs.flatMap(f => [`### ${f.q}`, f.a, ""]),
      ...(related.length
        ? [
            "## Related Machines",
            ...related.map(r => `- [${r.name}](/product/${r.slug})`),
          ]
        : []),
    ].join("\n");
    res.type("text/markdown; charset=utf-8").send(md);
  });

  app.get("/category/:slug.md", async (req: Request, res: Response) => {
    const procDef = ALL_PROCESSES.find(p => p.slug === req.params.slug);
    if (!procDef) return res.status(404).type("text/plain").send("# 404 Not Found\n");
    const catData = await queryCatalog({ process: procDef.slug, page: 1, pageSize: 48 });
    const md = [
      `# ${procDef.label} Machines — Okoboji Paper Studio`,
      "",
      `> ${buildCategoryGeoSummary(procDef, catData.total, catData.facets.priceRange, catData.facets.widthRange)}`,
      "",
      `## Machines (${catData.total})`,
      ...catData.items.map(
        p =>
          `- [${p.name}](/product/${p.slug}) — ${formatInr(p.salePriceInr ?? p.regularPriceInr)}${p.workingWidthMm ? ` (${p.workingWidthMm} mm)` : ""}`
      ),
    ].join("\n");
    res.type("text/markdown; charset=utf-8").send(md);
  });

  app.get("/guides/:slug.md", (req: Request, res: Response) => {
    const guide = getGuideBySlug(req.params.slug);
    if (!guide) return res.status(404).type("text/plain").send("# 404 Not Found\n");
    const md = [
      `# ${guide.title}`,
      "",
      `_By ${guide.author} · Published ${guide.datePublished} · Updated ${guide.dateModified}_`,
      "",
      `> ${guide.directAnswer}`,
      "",
      ...guide.sections.flatMap(s => [`## ${s.heading}`, s.body, ""]),
      "## Step-by-Step Checklist",
      ...guide.howToSteps.map((s, i) => `${i + 1}. **${s.name}**: ${s.text}`),
      "",
      "## Frequently Asked Questions",
      ...guide.faqs.flatMap(f => [`### ${f.q}`, f.a, ""]),
    ].join("\n");
    res.type("text/markdown; charset=utf-8").send(md);
  });

  // 5. INDEXNOW KEY VERIFICATION FILE & PING API
  app.get(`/${INDEXNOW_KEY}.txt`, (_req: Request, res: Response) => {
    res.type("text/plain; charset=utf-8").send(INDEXNOW_KEY);
  });

  app.post("/api/seo/indexnow", async (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req);
    const urls = Array.isArray(req.body?.urls)
      ? req.body.urls.filter((u: unknown): u is string => typeof u === "string" && u.length > 0)
      : ["/", "/catalog", "/guides", "/about", "/support"];
    const result = await pingIndexNow(urls, origin);
    res.json(result);
  });

  // Quick JSON summary of SEO/GEO endpoints for diagnostics & measurement
  app.get("/api/seo/status", async (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req);
    const all = await getAllPublishedProducts();
    res.json({
      ok: true,
      publicOrigin: origin,
      indexNowKeyFile: `/${INDEXNOW_KEY}.txt`,
      trainingBotsPolicy:
        String(process.env.ROBOTS_TRAINING_BOTS || "disallow").toLowerCase() === "allow"
          ? "allow"
          : "disallow",
      counts: {
        publishedProducts: all.length,
        categories: ALL_PROCESSES.length,
        guides: EDITORIAL_GUIDES.length,
        policies: POLICY_PAGES.length,
        jobs: SHOP_BY_JOBS.length,
        primaryCategories: PRIMARY_FOUR_PROCESSES.length,
      },
      endpoints: {
        robots: "/robots.txt",
        sitemapIndex: "/sitemap.xml",
        sitemapProducts: "/sitemap-products.xml",
        sitemapCollections: "/sitemap-collections.xml",
        sitemapGuides: "/sitemap-guides.xml",
        sitemapPages: "/sitemap-pages.xml",
        googleMerchantFeed: "/feeds/google-merchant.xml",
        bingMerchantXml: "/feeds/bing-merchant.xml",
        bingMerchantTsv: "/feeds/bing-merchant.tsv",
        llmsTxt: "/llms.txt",
      },
    });
  });
}
