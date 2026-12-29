import "dotenv/config";
import fs from "fs";
import path from "path";
import {
  products,
  type InsertProduct,
  type Product,
  type ProductFaq,
  type ProductOfferBlock,
  type ProductSpec,
} from "../drizzle/schema";
import { getDb } from "../server/db";
import type { PrimaryProcessSlug } from "../shared/catalog";

const FEATURED_LOCAL_PNGS: Record<number, string> = {
  2740: "/images/featured/cutting-520h.png",
  2786: "/images/featured/binding-60br.png",
  2739: "/images/featured/creasing-k330c.png",
  2747: "/images/featured/laminating-520.png",
};

/**
 * RFC-4180 compliant CSV parser handling embedded newlines and escaped quotes.
 */
export function parseCsv(content: string): Record<string, string>[] {
  const clean = content.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
        i++;
      } else if (ch === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map(h => h.trim());
  return rows
    .slice(1)
    .filter(r => r.some(cell => cell.trim().length > 0))
    .map(r => {
      const rec: Record<string, string> = {};
      headers.forEach((h, idx) => {
        rec[h] = r[idx] ?? "";
      });
      return rec;
    });
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugifyProductName(input: string): string {
  return input
    .toLowerCase()
    .replace(/&amp;/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180);
}

function cleanProductName(raw: string): string {
  let name = decodeHtmlEntities(raw);
  name = name.replace(/^(Okoboji)\s+\1\b/i, "Okoboji");
  const words = name.split(" ");
  if (words.length >= 8) {
    const tail4 = words.slice(-4).join(" ").toLowerCase();
    const prev4 = words.slice(-8, -4).join(" ").toLowerCase();
    if (tail4 === prev4) {
      name = words.slice(0, -4).join(" ");
    }
  }
  return name.trim();
}

function normalizeLiveDemoText(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = decodeHtmlEntities(raw);
  if (!cleaned) return null;
  return cleaned.replace(/^seclude\b/i, "Schedule");
}

function mapPrimaryProcess(categoryPath: string, name: string): PrimaryProcessSlug {
  const cat = categoryPath.toLowerCase();
  const n = name.toLowerCase();

  if (
    cat.includes("paper cutter") ||
    cat.includes("corner cutter") ||
    cat.includes("visiting card cutter")
  ) {
    return "cutting";
  }
  if (cat.includes("perfect binder") || cat.includes("binders")) {
    return "binding";
  }
  if (cat.includes("creaser") || cat.includes("half cut")) {
    return "creasing";
  }
  if (cat.includes("laminator") || cat.includes("lam compressor")) {
    return "laminating";
  }
  if (cat.includes("punch") || cat.includes("eyelet") || cat.includes("stapler")) {
    return "punching";
  }
  if (cat.includes("foil")) {
    return "foil-stamping";
  }
  if (cat.includes("id card")) {
    return "id-card";
  }
  if (cat.includes("sublimation")) {
    return "sublimation";
  }
  if (cat.includes("badge")) {
    return "badge-making";
  }
  if (n.includes("cutter")) return "cutting";
  if (n.includes("binder")) return "binding";
  if (n.includes("creaser")) return "creasing";
  if (n.includes("laminator")) return "laminating";
  return "finishing";
}

function computeJobTags(
  primaryProcess: PrimaryProcessSlug,
  categoryPath: string,
  name: string,
  shortDesc: string
): string[] {
  const hay = `${categoryPath} ${name} ${shortDesc}`.toLowerCase();
  const tags = new Set<string>();

  if (
    hay.includes("visiting card") ||
    hay.includes("business card") ||
    hay.includes("id card") ||
    hay.includes("corner cutter") ||
    hay.includes("slot punch") ||
    hay.includes("pvc card")
  ) {
    tags.add("cards");
  }
  if (
    primaryProcess === "binding" ||
    hay.includes("ream cutter") ||
    hay.includes("hydraulic") ||
    hay.includes("guillotine") ||
    hay.includes("book") ||
    hay.includes("stapler")
  ) {
    tags.add("books");
  }
  if (
    primaryProcess === "creasing" ||
    primaryProcess === "laminating" ||
    primaryProcess === "foil-stamping" ||
    hay.includes("brochure") ||
    hay.includes("menu") ||
    hay.includes("perforat")
  ) {
    tags.add("brochures");
  }
  if (
    hay.includes("half cut") ||
    hay.includes("half-cut") ||
    hay.includes("sticker") ||
    hay.includes("label") ||
    hay.includes("rigid box") ||
    hay.includes("gluing") ||
    hay.includes("cold laminator") ||
    hay.includes("foil")
  ) {
    tags.add("labels");
  }
  return Array.from(tags);
}

function parseSpecsFromShortDescription(raw: string): ProductSpec[] {
  if (!raw) return [];
  const normalized = raw.replace(/\\n/g, "\n").replace(/\r\n/g, "\n");
  const lines = normalized
    .split("\n")
    .map(l => l.trim())
    .filter(Boolean);

  const specs: ProductSpec[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0 || colonIdx > 50) continue;
    const label = decodeHtmlEntities(line.slice(0, colonIdx)).replace(/^[-•*]\s*/, "");
    const value = decodeHtmlEntities(line.slice(colonIdx + 1));
    if (!label || !value) continue;
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    specs.push({ label, value, key });
  }
  return specs;
}

function parseOfferBlocks(row: Record<string, string>): ProductOfferBlock[] {
  const texts = (row["Offer Blocks Text"] || "").split("|").map(s => decodeHtmlEntities(s));
  const urls = (row["Offer Blocks URLs"] || "").split("|").map(s => s.trim());
  const nums = (row["Offer Blocks WhatsApp Numbers"] || "").split("|").map(s => s.trim());
  const msgs = (row["Offer Blocks WhatsApp Messages"] || "").split("|").map(s => s.trim());

  const blocks: ProductOfferBlock[] = [];
  for (let i = 0; i < texts.length; i++) {
    const label = texts[i];
    if (!label) continue;
    blocks.push({
      label,
      iconUrl: urls[i] ? urls[i].replace(/^http:\/\//i, "https://") : null,
      whatsappNumber: nums[i] || null,
      whatsappMessage: msgs[i] || null,
    });
  }
  return blocks;
}

function sanitizeMerchantJsonLd(raw: string | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  try {
    const parsed = JSON.parse(trimmed);
    return JSON.stringify(parsed);
  } catch {
    return null;
  }
}

function detectDriveType(categoryPath: string, name: string, specs: ProductSpec[]): string {
  const hay = `${categoryPath} ${name} ${specs.map(s => `${s.label} ${s.value}`).join(" ")}`.toLowerCase();
  if (hay.includes("hydraulic")) return "Hydraulic";
  if (hay.includes("pneumatic")) return "Pneumatic";
  if (hay.includes("fully automatic") || hay.includes("auto pickup") || hay.includes("automatic")) {
    return "Automatic";
  }
  if (hay.includes("semi auto") || hay.includes("semi-auto")) return "Semi-Automatic";
  if (hay.includes("electric") || hay.includes("digital") || hay.includes("220v") || hay.includes("motor")) {
    return "Electric";
  }
  return "Manual";
}

function extractWorkingWidthMm(name: string, specs: ProductSpec[]): number | null {
  const widthSpec = specs.find(
    s =>
      /(cutting width|working width|paper width|feeding breadth|laminat.*width|max\.?\s*width|cutting length|binding length|width)/i.test(
        s.label
      ) && !/dimension|footprint|machine size/i.test(s.label)
  );

  const parseMm = (text: string): number | null => {
    const rangeMm = text.match(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*mm/i);
    if (rangeMm) return Math.round(Number(rangeMm[2]));
    const singleMm = text.match(/(\d{2,4}(?:\.\d+)?)\s*mm/i);
    if (singleMm) return Math.round(Number(singleMm[1]));
    const inch = text.match(/(\d+(?:\.\d+)?)\s*(?:inch|inches|")/i);
    if (inch) return Math.round(Number(inch[1]) * 25.4);
    const cm = text.match(/(\d{2,3}(?:\.\d+)?)\s*cm/i);
    if (cm) return Math.round(Number(cm[1]) * 10);
    return null;
  };

  if (widthSpec) {
    const val = parseMm(widthSpec.value);
    if (val && val >= 50 && val <= 2500) return val;
  }

  const titleVal = parseMm(name);
  if (titleVal && titleVal >= 100 && titleVal <= 2500) return titleVal;
  if (/\bA3\+?\b/i.test(name)) return 330;
  if (/\bB4\b/i.test(name)) return 364;
  if (/\bA4\b/i.test(name)) return 297;
  return null;
}

function extractSheetSize(name: string, specs: ProductSpec[]): string | null {
  const sizeSpec = specs.find(s =>
    /^(size|paper size|max\.?\s*size|sheet size|format)$/i.test(s.label)
  );
  if (sizeSpec) return sizeSpec.value.slice(0, 60);
  const m = name.match(/\b(A3\+|A3|A4|A5|A6|B4|13"|18"|24"|40"|63")\b/i);
  return m ? m[1].toUpperCase() : null;
}

function extractSpecValue(specs: ProductSpec[], pattern: RegExp): string | null {
  const found = specs.find(s => pattern.test(s.label));
  return found ? found.value.slice(0, 115) : null;
}

function clip(val: string | null | undefined, max: number): string | null {
  if (!val) return null;
  const clean = val.trim();
  if (!clean) return null;
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function parseFaqs(raw: string): ProductFaq[] {
  if (!raw) return [];
  const normalized = raw.replace(/\\n/g, "\n").replace(/\r\n/g, "\n").trim();
  const blocks = normalized.split(/\n(?=[Qq][\s.:])/);
  const faqs: ProductFaq[] = [];
  for (const block of blocks) {
    const parts = block.split(/\n?[Aa][\s.:]+/);
    if (parts.length >= 2) {
      const q = decodeHtmlEntities(parts[0].replace(/^[Qq][\s.:]+/, ""));
      const a = decodeHtmlEntities(parts.slice(1).join(" "));
      if (q && a) faqs.push({ q, a });
    }
  }
  return faqs.slice(0, 8);
}

function parseKeyFeatures(raw: string): string[] {
  if (!raw) return [];
  return raw
    .replace(/\\n/g, "\n")
    .split(/\n|\|/)
    .map(l => decodeHtmlEntities(l.replace(/^[-•*]\s*/, "")))
    .filter(l => l.length > 8)
    .slice(0, 10);
}

function resolveImages(wpId: number, rawImages: string): string[] {
  const list: string[] = [];
  const localFeatured = FEATURED_LOCAL_PNGS[wpId];
  if (localFeatured) {
    list.push(localFeatured);
  }

  const localProductsDir = path.resolve(process.cwd(), "client/public/images/products");
  const rawUrls = (rawImages || "")
    .split(",")
    .map(u => u.trim())
    .filter(Boolean)
    .map(u => u.replace(/^http:\/\//i, "https://"));

  rawUrls.forEach((url, idx) => {
    const localPngFile = path.join(localProductsDir, `${wpId}-${idx + 1}.png`);
    const resolved = fs.existsSync(localPngFile)
      ? `/images/products/${wpId}-${idx + 1}.png`
      : url;
    if (!list.includes(resolved)) {
      list.push(resolved);
    }
  });

  return list;
}

function parsePrice(val: string | undefined): number | null {
  if (!val) return null;
  const num = Number(String(val).replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num);
}

export function parseWordpressCsvToRecords(rawContent: string): InsertProduct[] {
  const rows = parseCsv(rawContent);
  const usedSlugs = new Set<string>();
  const records: InsertProduct[] = [];

  for (const r of rows) {
    const wpId = Number(r["ID"]);
    if (!Number.isFinite(wpId) || wpId <= 0) continue;

    const name = cleanProductName(r["Name"] || `Okoboji Machine ${wpId}`);
    let baseSlug = slugifyProductName(name);
    if (!baseSlug) baseSlug = `okoboji-${wpId}`;
    let slug = baseSlug;
    if (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${wpId}`;
    }
    usedSlugs.add(slug);

    const categoryPath = decodeHtmlEntities(r["Categories"] || "Finishing Equipment");
    const catParts = categoryPath
      .split(">")
      .map(s => s.trim())
      .filter(Boolean);
    const topCategory = catParts[0] || "Finishing Equipment";
    const subCategory = catParts[1] || null;
    const primaryProcess = mapPrimaryProcess(categoryPath, name);
    const specs = parseSpecsFromShortDescription(r["Short description"] || "");
    const driveType = detectDriveType(categoryPath, name, specs);
    const workingWidthMm = extractWorkingWidthMm(name, specs);
    const maxThickness = extractSpecValue(specs, /(thickness|capacity|sheets|gsm)/i);
    const sheetSize = extractSheetSize(name, specs);
    const weightKg =
      (r["Weight (kg)"] || "").trim() || extractSpecValue(specs, /^weight$/i);
    const lengthCm = clip(r["Length (cm)"], 22);
    const widthCm = clip(r["Width (cm)"], 22);
    const heightCm = clip(r["Height (cm)"], 22);
    const footprintFromCols =
      lengthCm && widthCm && heightCm ? `${lengthCm} × ${widthCm} × ${heightCm} cm` : null;
    const footprintMm =
      extractSpecValue(specs, /(dimension|footprint|machine size)/i) || footprintFromCols;
    const powerSpec = extractSpecValue(specs, /(power|voltage|motor)/i);
    const speedSpec = extractSpecValue(specs, /(speed|working rate)/i);

    const modelSpec = extractSpecValue(specs, /^model/i);
    const modelName =
      decodeHtmlEntities(r["Model Name"] || r["Meta: _product_model_name"] || modelSpec || "") ||
      null;

    const regularPriceInr = parsePrice(r["Regular price"]);
    const salePriceInr = parsePrice(r["Sale price"]);

    const rawStock = (r["In stock?"] || "").trim().toLowerCase();
    const stockQtyNum = Number(r["Stock"] || "1");
    let stockStatus: "in_stock" | "backorder" | "quote_only" | "unavailable" = "in_stock";
    let inStock = true;
    if (!salePriceInr && !regularPriceInr) {
      stockStatus = "quote_only";
      inStock = false;
    } else if (rawStock === "backorder") {
      stockStatus = "backorder";
      inStock = false;
    } else if (rawStock === "0" || rawStock === "false") {
      stockStatus = "unavailable";
      inStock = false;
    }

    const lowStockNum = Number(r["Low stock amount"] || "");
    const lowStockThreshold =
      Number.isFinite(lowStockNum) && lowStockNum > 0 ? Math.round(lowStockNum) : 2;
    const backordersRaw = (r["Backorders allowed?"] || "0").trim().toLowerCase();
    const backordersAllowed =
      backordersRaw === "1" || backordersRaw === "yes" || backordersRaw === "notify";
    const taxStatus = clip(r["Tax status"], 30) || "taxable";
    const positionNum = Number(r["Position"] || "0");

    const imagesJson = resolveImages(wpId, r["Images"] || "");
    const upsellSkusJson = (r["Upsells"] || "")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);
    const crossSellSkusJson = (r["Cross-sells"] || "")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);

    const jobTags = computeJobTags(
      primaryProcess,
      categoryPath,
      name,
      r["Short description"] || ""
    );

    const videoUrl =
      (r["Meta: _okoboji_product_video_url"] || r["Meta: Videos"] || "").trim() || null;

    const seoTitleRaw =
      r["Okoboji SEO Title"] ||
      r["Meta: _okoboji_seo_title"] ||
      r["Meta: _okoboji_page_seo_title"] ||
      "";
    const seoDescRaw =
      r["Okoboji SEO Description"] ||
      r["Meta: _okoboji_seo_description"] ||
      r["Meta: _okoboji_page_seo_description"] ||
      "";

    const offerBlocksJson = parseOfferBlocks(r);
    const liveDemoText = clip(normalizeLiveDemoText(r["Meta: _okoboji_live_demo_text"]), 118);
    const liveDemoWhatsapp = clip(r["Meta: _okoboji_live_demo_whatsapp"], 38);
    const liveDemoMessage =
      (r["Meta: _okoboji_live_demo_message"] || "").replace(/\\n/g, "\n").trim() || null;
    const whatsappMessage =
      (r["Meta: _okoboji_whatsapp_message"] || "").replace(/\\n/g, "\n").trim() || null;
    const brandLogoUrl = clip(
      (r["Meta: _okoboji_brand_logo"] || "").trim().replace(/^http:\/\//i, "https://"),
      295
    );
    const merchantJsonLd = sanitizeMerchantJsonLd(r["Meta: _okoboji_custom_merchant_json"]);
    const rawGmcCond = (r["Meta: _xfgmc_condition"] || "").trim().toLowerCase();
    const gmcCondition = !rawGmcCond || rawGmcCond === "default" ? "new" : clip(rawGmcCond, 30);

    const searchKeywords = [
      name,
      r["SKU"],
      modelName,
      categoryPath,
      primaryProcess,
      driveType,
      sheetSize,
      workingWidthMm ? `${workingWidthMm}mm` : "",
      ...jobTags,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    records.push({
      wpId,
      slug,
      sku: clip(r["SKU"], 118),
      name: clip(name, 250) || `Okoboji Machine ${wpId}`,
      modelName: clip(modelName, 175),
      brand: clip(decodeHtmlEntities(r["Brands"] || "Okoboji"), 96) || "Okoboji",
      primaryProcess,
      categoryPath: clip(categoryPath, 250) || "Finishing Equipment",
      categorySlug: clip(slugifyProductName(topCategory), 118) || "finishing-equipment",
      subCategory: clip(subCategory, 118),
      jobTags,
      driveType: clip(driveType, 46),
      workingWidthMm,
      maxThickness: clip(maxThickness, 62),
      sheetSize: clip(sheetSize, 62),
      weightKg: clip(weightKg, 46),
      lengthCm,
      widthCm,
      heightCm,
      footprintMm: clip(footprintMm, 118),
      powerSpec: clip(powerSpec, 118),
      speedSpec: clip(speedSpec, 118),
      shortDescription: (r["Short description"] || "").replace(/\\n/g, "\n").trim() || null,
      description: (r["Description"] || "").replace(/\\n/g, "\n").trim() || null,
      specsJson: specs,
      keyFeaturesJson: parseKeyFeatures(r["Key Features"] || ""),
      faqsJson: parseFaqs(r["Product FAQs"] || ""),
      offerBlocksJson,
      regularPriceInr,
      salePriceInr,
      inStock,
      stockStatus,
      stockQty: Number.isFinite(stockQtyNum) && stockQtyNum > 0 ? Math.round(stockQtyNum) : 1,
      lowStockThreshold,
      reorderPoint: Math.max(lowStockThreshold + 1, 3),
      backordersAllowed,
      taxStatus,
      position: Number.isFinite(positionNum) ? Math.round(positionNum) : 0,
      imagesJson,
      videoUrl: clip(videoUrl, 295),
      upsellSkusJson,
      crossSellSkusJson,
      whatsappNumber: clip(r["Meta: _okoboji_whatsapp_number"], 38),
      whatsappMessage,
      liveDemoText,
      liveDemoWhatsapp,
      liveDemoMessage,
      brandLogoUrl,
      showroomText: clip(r["Meta: _okoboji_location_text"], 118),
      showroomUrl: clip(r["Meta: _okoboji_location_url"], 295),
      seoTitle: clip(decodeHtmlEntities(seoTitleRaw), 250),
      seoDescription: decodeHtmlEntities(seoDescRaw) || null,
      merchantJsonLd,
      gmcCondition,
      searchKeywords,
      published: (r["Published"] || "1").trim() === "1",
      featured:
        Boolean(FEATURED_LOCAL_PNGS[wpId]) ||
        [2731, 2740, 2786, 2739, 2747, 2796, 2746, 2896].includes(wpId),
    });
  }

  return records;
}

function csvEscape(val: unknown): string {
  const s = val == null ? "" : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportProductsToCsv(rows: Product[]): string {
  const headers = [
    "ID",
    "SKU",
    "Name",
    "Model Name",
    "Brands",
    "Published",
    "Is featured?",
    "Primary Process",
    "Categories",
    "Drive Type",
    "Working Width (mm)",
    "Regular price",
    "Sale price",
    "Cost Price (INR)",
    "In stock?",
    "Stock Status",
    "Stock",
    "Low stock amount",
    "Backorders allowed?",
    "Tax status",
    "Weight (kg)",
    "Length (cm)",
    "Width (cm)",
    "Height (cm)",
    "Warehouse Location",
    "Supplier",
    "Short description",
    "Description",
    "Images",
    "Meta: _okoboji_whatsapp_number",
    "Meta: _okoboji_whatsapp_message",
    "Meta: _okoboji_live_demo_text",
    "Meta: _okoboji_live_demo_whatsapp",
    "Meta: _okoboji_live_demo_message",
    "Meta: _okoboji_location_text",
    "Meta: _okoboji_location_url",
    "Offer Blocks Text",
    "Offer Blocks URLs",
    "Okoboji SEO Title",
    "Okoboji SEO Description",
    "Meta: _okoboji_custom_merchant_json",
  ];

  const lines = [headers.map(csvEscape).join(",")];
  for (const p of rows) {
    const blocks = Array.isArray(p.offerBlocksJson) ? p.offerBlocksJson : [];
    const values = [
      p.wpId,
      p.sku ?? "",
      p.name,
      p.modelName ?? "",
      p.brand,
      p.published ? "1" : "0",
      p.featured ? "1" : "0",
      p.primaryProcess,
      p.categoryPath,
      p.driveType ?? "",
      p.workingWidthMm ?? "",
      p.regularPriceInr ?? "",
      p.salePriceInr ?? "",
      p.costPriceInr ?? "",
      p.stockStatus === "backorder" ? "backorder" : p.inStock ? "1" : "0",
      p.stockStatus,
      p.stockQty,
      p.lowStockThreshold,
      p.backordersAllowed ? "1" : "0",
      p.taxStatus,
      p.weightKg ?? "",
      p.lengthCm ?? "",
      p.widthCm ?? "",
      p.heightCm ?? "",
      p.warehouseLocation ?? "",
      p.supplierName ?? "",
      p.shortDescription ?? "",
      p.description ?? "",
      (p.imagesJson ?? []).join(", "),
      p.whatsappNumber ?? "",
      p.whatsappMessage ?? "",
      p.liveDemoText ?? "",
      p.liveDemoWhatsapp ?? "",
      p.liveDemoMessage ?? "",
      p.showroomText ?? "",
      p.showroomUrl ?? "",
      blocks.map(b => b.label).join("|"),
      blocks.map(b => b.iconUrl ?? "").join("|"),
      p.seoTitle ?? "",
      p.seoDescription ?? "",
      p.merchantJsonLd ?? "",
    ];
    lines.push(values.map(csvEscape).join(","));
  }
  return lines.join("\n");
}

export async function importWordpressCsv(csvPath?: string) {
  const resolvedPath =
    csvPath || path.resolve(process.cwd(), "data/wordpress_data.csv");
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`CSV file not found at ${resolvedPath}`);
  }

  const db = await getDb();
  if (!db) {
    throw new Error("Database connection unavailable. Check DATABASE_URL.");
  }

  const rawContent = fs.readFileSync(resolvedPath, "utf-8");
  const records = parseWordpressCsvToRecords(rawContent);
  console.log(`[Import] Parsed ${records.length} rows with full metadata from ${resolvedPath}`);

  let imported = 0;
  for (const record of records) {
    await db
      .insert(products)
      .values(record)
      .onDuplicateKeyUpdate({
        set: {
          slug: record.slug,
          sku: record.sku,
          name: record.name,
          modelName: record.modelName,
          brand: record.brand,
          primaryProcess: record.primaryProcess,
          categoryPath: record.categoryPath,
          categorySlug: record.categorySlug,
          subCategory: record.subCategory,
          jobTags: record.jobTags,
          driveType: record.driveType,
          workingWidthMm: record.workingWidthMm,
          maxThickness: record.maxThickness,
          sheetSize: record.sheetSize,
          weightKg: record.weightKg,
          lengthCm: record.lengthCm,
          widthCm: record.widthCm,
          heightCm: record.heightCm,
          footprintMm: record.footprintMm,
          powerSpec: record.powerSpec,
          speedSpec: record.speedSpec,
          shortDescription: record.shortDescription,
          description: record.description,
          specsJson: record.specsJson,
          keyFeaturesJson: record.keyFeaturesJson,
          faqsJson: record.faqsJson,
          offerBlocksJson: record.offerBlocksJson,
          regularPriceInr: record.regularPriceInr,
          salePriceInr: record.salePriceInr,
          inStock: record.inStock,
          stockStatus: record.stockStatus,
          stockQty: record.stockQty,
          lowStockThreshold: record.lowStockThreshold,
          reorderPoint: record.reorderPoint,
          backordersAllowed: record.backordersAllowed,
          taxStatus: record.taxStatus,
          position: record.position,
          imagesJson: record.imagesJson,
          videoUrl: record.videoUrl,
          upsellSkusJson: record.upsellSkusJson,
          crossSellSkusJson: record.crossSellSkusJson,
          whatsappNumber: record.whatsappNumber,
          whatsappMessage: record.whatsappMessage,
          liveDemoText: record.liveDemoText,
          liveDemoWhatsapp: record.liveDemoWhatsapp,
          liveDemoMessage: record.liveDemoMessage,
          brandLogoUrl: record.brandLogoUrl,
          showroomText: record.showroomText,
          showroomUrl: record.showroomUrl,
          seoTitle: record.seoTitle,
          seoDescription: record.seoDescription,
          merchantJsonLd: record.merchantJsonLd,
          gmcCondition: record.gmcCondition,
          searchKeywords: record.searchKeywords,
          published: record.published,
          featured: record.featured,
        },
      });
    imported++;
  }

  console.log(`[Import] Successfully imported/updated ${imported} Okoboji products with full metadata.`);
  return { imported };
}

const entryPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
const isCliScript =
  Boolean(entryPath) &&
  /import-wordpress-csv\.(ts|mts|js|mjs)$/i.test(path.basename(entryPath)) &&
  entryPath === path.resolve(new URL(import.meta.url).pathname);

if (isCliScript) {
  importWordpressCsv(process.argv[2])
    .then(() => process.exit(0))
    .catch(err => {
      console.error("[Import] Failed:", err);
      process.exit(1);
    });
}
