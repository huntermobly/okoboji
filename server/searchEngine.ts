import { sql } from "drizzle-orm";
import type { Product } from "../drizzle/schema";
import { ALL_PROCESSES, expandSearchTerms, formatInr } from "../shared/catalog";
import { buildProductFaqs, EDITORIAL_GUIDES } from "../shared/seoContent";
import { getAllPublishedProducts, getDb } from "./db";

/**
 * Fast bounded Levenshtein distance for typo-tolerant search
 * (e.g., "laminater" -> "laminator", "guilotine" -> "guillotine", "creeser" -> "creaser").
 */
export function levenshtein(a: string, b: string, maxDist = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr.push(val);
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    prev = curr;
  }
  return prev[b.length];
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(t => t.length >= 2);
}

/**
 * Score a target text against raw query, tokens, expanded synonyms, and typo tolerance.
 */
export function scoreTextMatch(
  rawQuery: string,
  expandedTerms: string[],
  fields: { primary: string; sku?: string | null; model?: string | null; body: string }
): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 1;

  const primary = fields.primary.toLowerCase();
  const sku = (fields.sku ?? "").toLowerCase();
  const model = (fields.model ?? "").toLowerCase();
  const hay = `${primary} ${sku} ${model} ${fields.body.toLowerCase()}`;

  // Exact & prefix boosts
  if (sku && sku === q) return 120;
  if (model && model === q) return 115;
  if (primary === q) return 110;
  if (sku && sku.includes(q)) return 95;
  if (model && model.includes(q)) return 90;
  if (primary.includes(q)) return 80;

  const qTokens = tokenize(q);
  if (qTokens.length > 0 && qTokens.every(t => hay.includes(t))) {
    return 68;
  }

  // Synonym expansion match
  for (const syn of expandedTerms) {
    if (syn !== q && hay.includes(syn)) {
      return 52;
    }
  }

  // Typo-tolerant fuzzy token matching (Levenshtein <= 1 for 4-5 char tokens, <= 2 for 6+ char tokens)
  if (qTokens.length > 0) {
    const hayTokens = Array.from(new Set(tokenize(hay)));
    let matchedTokens = 0;
    for (const qt of qTokens) {
      if (hay.includes(qt)) {
        matchedTokens += 1;
        continue;
      }
      if (qt.length >= 4) {
        const allowed = qt.length >= 6 ? 2 : 1;
        const fuzzyHit = hayTokens.some(ht => levenshtein(qt, ht, allowed) <= allowed);
        if (fuzzyHit) {
          matchedTokens += 0.85;
        }
      }
    }
    if (matchedTokens >= qTokens.length * 0.75 && matchedTokens > 0) {
      return Math.round(32 + (matchedTokens / qTokens.length) * 18);
    }
  }

  return 0;
}

export interface UnifiedSearchInput {
  q: string;
  process?: string;
  driveType?: string;
  availability?: "all" | "in_stock" | "backorder" | "quote_only";
  minWidthMm?: number;
  maxWidthMm?: number;
  minPriceInr?: number;
  maxPriceInr?: number;
  sort?: "relevance" | "featured" | "price_asc" | "price_desc" | "width_desc" | "name_asc";
  limit?: number;
  logQuery?: boolean;
}

export interface UnifiedSearchResponse {
  query: string;
  expandedSynonyms: string[];
  products: Array<{
    id: number;
    slug: string;
    name: string;
    sku: string | null;
    modelName: string | null;
    primaryProcess: string;
    categoryPath: string;
    driveType: string | null;
    workingWidthMm: number | null;
    priceInr: number | null;
    priceFormatted: string;
    stockStatus: string;
    thumbnail: string | null;
    score: number;
  }>;
  totalProducts: number;
  collections: Array<{
    slug: string;
    label: string;
    shortLabel: string;
    description: string;
    count: number;
    url: string;
  }>;
  guides: Array<{
    slug: string;
    title: string;
    category: string;
    directAnswer: string;
    url: string;
  }>;
  faqs: Array<{
    question: string;
    answer: string;
    sourceTitle: string;
    sourceUrl: string;
  }>;
  suggestions: string[];
}

const POPULAR_FALLBACK_QUERIES = [
  "hydraulic paper cutter",
  "520H",
  "perfect book binder",
  "digital creaser",
  "thermal roll laminator",
  "visiting card cutter",
  "digital foil printer",
  "wiro binding",
];

export async function runUnifiedSearch(
  input: UnifiedSearchInput
): Promise<UnifiedSearchResponse> {
  const rawQ = input.q.trim();
  const expanded = expandSearchTerms(rawQ);
  const allProducts = await getAllPublishedProducts();

  // Count per process
  const procCounts = new Map<string, number>();
  for (const p of allProducts) {
    procCounts.set(p.primaryProcess, (procCounts.get(p.primaryProcess) ?? 0) + 1);
  }

  // 1. Score & filter products
  const scoredProducts: Array<{ p: Product; score: number }> = [];
  for (const p of allProducts) {
    const score = rawQ
      ? scoreTextMatch(rawQ, expanded, {
          primary: p.name,
          sku: p.sku,
          model: p.modelName,
          body: `${p.categoryPath} ${p.driveType ?? ""} ${p.sheetSize ?? ""} ${p.workingWidthMm ? `${p.workingWidthMm}mm` : ""} ${p.searchKeywords ?? ""} ${p.shortDescription ?? ""}`,
        })
      : 1;

    if (score <= 0) continue;
    if (input.process && input.process !== "all" && p.primaryProcess !== input.process) continue;
    if (input.driveType && input.driveType !== "all" && p.driveType !== input.driveType) continue;
    if (input.availability && input.availability !== "all" && p.stockStatus !== input.availability) {
      continue;
    }
    if (typeof input.minWidthMm === "number" && input.minWidthMm > 0) {
      if (!p.workingWidthMm || p.workingWidthMm < input.minWidthMm) continue;
    }
    if (typeof input.maxWidthMm === "number" && input.maxWidthMm > 0) {
      if (!p.workingWidthMm || p.workingWidthMm > input.maxWidthMm) continue;
    }
    const price = p.salePriceInr ?? p.regularPriceInr ?? 0;
    if (typeof input.minPriceInr === "number" && input.minPriceInr > 0 && price < input.minPriceInr) {
      continue;
    }
    if (typeof input.maxPriceInr === "number" && input.maxPriceInr > 0 && price > input.maxPriceInr) {
      continue;
    }

    scoredProducts.push({ p, score });
  }

  const sortMode = input.sort ?? "relevance";
  scoredProducts.sort((a, b) => {
    const priceA = a.p.salePriceInr ?? a.p.regularPriceInr ?? 0;
    const priceB = b.p.salePriceInr ?? b.p.regularPriceInr ?? 0;
    switch (sortMode) {
      case "price_asc":
        return priceA - priceB;
      case "price_desc":
        return priceB - priceA;
      case "width_desc":
        return (b.p.workingWidthMm ?? 0) - (a.p.workingWidthMm ?? 0);
      case "name_asc":
        return a.p.name.localeCompare(b.p.name);
      case "featured":
        if (a.p.featured !== b.p.featured) return a.p.featured ? -1 : 1;
        return b.score - a.score;
      case "relevance":
      default:
        if (b.score !== a.score) return b.score - a.score;
        if (a.p.featured !== b.p.featured) return a.p.featured ? -1 : 1;
        return a.p.name.localeCompare(b.p.name);
    }
  });

  const limit = Math.min(48, Math.max(1, input.limit ?? 18));

  // 2. Score collections
  const collections = ALL_PROCESSES.map(proc => ({
    proc,
    score: rawQ
      ? scoreTextMatch(rawQ, expanded, {
          primary: proc.label,
          body: `${proc.shortLabel} ${proc.description} ${proc.slug}`,
        })
      : 1,
  }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map(({ proc }) => ({
      slug: proc.slug,
      label: proc.label,
      shortLabel: proc.shortLabel,
      description: proc.description,
      count: procCounts.get(proc.slug) ?? 0,
      url: `/category/${proc.slug}`,
    }));

  // 3. Score guides
  const guides = EDITORIAL_GUIDES.map(g => ({
    g,
    score: rawQ
      ? scoreTextMatch(rawQ, expanded, {
          primary: g.title,
          body: `${g.category} ${g.directAnswer} ${g.keywords.join(" ")} ${g.sections.map(s => s.heading).join(" ")}`,
        })
      : 1,
  }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map(({ g }) => ({
      slug: g.slug,
      title: g.title,
      category: g.category,
      directAnswer: g.directAnswer,
      url: `/guides/${g.slug}`,
    }));

  // 4. Score FAQs (guides + top matching products)
  const faqCandidates: Array<{
    question: string;
    answer: string;
    sourceTitle: string;
    sourceUrl: string;
    score: number;
  }> = [];

  if (rawQ) {
    for (const g of EDITORIAL_GUIDES) {
      for (const faq of g.faqs) {
        const s = scoreTextMatch(rawQ, expanded, {
          primary: faq.q,
          body: faq.a,
        });
        if (s > 0) {
          faqCandidates.push({
            question: faq.q,
            answer: faq.a,
            sourceTitle: g.title,
            sourceUrl: `/guides/${g.slug}`,
            score: s,
          });
        }
      }
    }
    for (const { p } of scoredProducts.slice(0, 6)) {
      for (const faq of buildProductFaqs(p).slice(0, 2)) {
        const s = scoreTextMatch(rawQ, expanded, {
          primary: faq.q,
          body: faq.a,
        });
        if (s > 0) {
          faqCandidates.push({
            question: faq.q,
            answer: faq.a,
            sourceTitle: p.name,
            sourceUrl: `/product/${p.slug}`,
            score: s,
          });
        }
      }
    }
  }
  faqCandidates.sort((a, b) => b.score - a.score);

  const totalHits = scoredProducts.length + collections.length + guides.length + faqCandidates.length;

  // 5. Privacy-safe query logging (normalized query + result count only — NO IP, NO PII)
  if (input.logQuery && rawQ.length >= 2) {
    void recordSearchQuery(rawQ, totalHits).catch(() => {
      /* non-blocking */
    });
  }

  // 6. Smart suggestions when zero or few results
  const suggestions =
    totalHits === 0
      ? POPULAR_FALLBACK_QUERIES.slice(0, 6)
      : expanded.filter(t => t !== rawQ.toLowerCase()).slice(0, 5);

  return {
    query: rawQ,
    expandedSynonyms: expanded.filter(t => t !== rawQ.toLowerCase()).slice(0, 6),
    products: scoredProducts.slice(0, limit).map(({ p, score }) => {
      const priceInr = p.salePriceInr ?? p.regularPriceInr;
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        sku: p.sku,
        modelName: p.modelName,
        primaryProcess: p.primaryProcess,
        categoryPath: p.categoryPath,
        driveType: p.driveType,
        workingWidthMm: p.workingWidthMm,
        priceInr,
        priceFormatted: formatInr(priceInr),
        stockStatus: p.stockStatus,
        thumbnail: p.imagesJson?.[0] ?? null,
        score,
      };
    }),
    totalProducts: scoredProducts.length,
    collections,
    guides,
    faqs: faqCandidates.slice(0, 5).map(({ score: _s, ...rest }) => rest),
    suggestions,
  };
}

// ============================================================================
// PRIVACY-SAFE SEARCH QUERY LOGGING & ANALYTICS (NO PII / NO IP / NO USER ID)
// ============================================================================

let searchLogTableReady = false;
const memoryFallbackLogs = new Map<
  string,
  { query: string; count: number; zeroResultCount: number; lastResultCount: number; lastSearchedAt: string }
>();

async function ensureSearchLogTable() {
  if (searchLogTableReady) return true;
  const db = await getDb();
  if (!db) return false;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS search_query_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        normalizedQuery VARCHAR(160) NOT NULL UNIQUE,
        searchCount INT NOT NULL DEFAULT 1,
        zeroResultCount INT NOT NULL DEFAULT 0,
        lastResultCount INT NOT NULL DEFAULT 0,
        lastSearchedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_search_count (searchCount),
        INDEX idx_zero_result_count (zeroResultCount)
      )
    `);
    searchLogTableReady = true;
    return true;
  } catch (err) {
    console.warn("[SearchLog] Falling back to in-memory telemetry:", err);
    return false;
  }
}

export async function recordSearchQuery(rawQuery: string, resultCount: number): Promise<void> {
  const normalized = rawQuery
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .slice(0, 140);
  if (normalized.length < 2) return;

  const isZero = resultCount === 0 ? 1 : 0;

  // Always update in-memory mirror
  const mem = memoryFallbackLogs.get(normalized);
  memoryFallbackLogs.set(normalized, {
    query: normalized,
    count: (mem?.count ?? 0) + 1,
    zeroResultCount: (mem?.zeroResultCount ?? 0) + isZero,
    lastResultCount: resultCount,
    lastSearchedAt: new Date().toISOString(),
  });

  const ready = await ensureSearchLogTable();
  if (!ready) return;
  const db = await getDb();
  if (!db) return;

  await db.execute(sql`
    INSERT INTO search_query_logs (normalizedQuery, searchCount, zeroResultCount, lastResultCount)
    VALUES (${normalized}, 1, ${isZero}, ${resultCount})
    ON DUPLICATE KEY UPDATE
      searchCount = searchCount + 1,
      zeroResultCount = zeroResultCount + ${isZero},
      lastResultCount = ${resultCount},
      lastSearchedAt = CURRENT_TIMESTAMP
  `);
}

export async function getSearchAnalyticsSummary() {
  const ready = await ensureSearchLogTable();
  const db = await getDb();

  if (ready && db) {
    try {
      const topRes = await db.execute(sql`
        SELECT normalizedQuery, searchCount, zeroResultCount, lastResultCount, lastSearchedAt
        FROM search_query_logs
        ORDER BY searchCount DESC, lastSearchedAt DESC
        LIMIT 20
      `);
      const zeroRes = await db.execute(sql`
        SELECT normalizedQuery, searchCount, zeroResultCount, lastResultCount, lastSearchedAt
        FROM search_query_logs
        WHERE zeroResultCount > 0
        ORDER BY zeroResultCount DESC, lastSearchedAt DESC
        LIMIT 20
      `);
      const totalsRes = await db.execute(sql`
        SELECT
          COALESCE(SUM(searchCount), 0) AS totalSearches,
          COALESCE(SUM(zeroResultCount), 0) AS totalZeroResults,
          COUNT(*) AS uniqueQueries
        FROM search_query_logs
      `);

      const topRows = (Array.isArray(topRes[0]) ? topRes[0] : []) as Array<Record<string, unknown>>;
      const zeroRows = (Array.isArray(zeroRes[0]) ? zeroRes[0] : []) as Array<Record<string, unknown>>;
      const totRow = ((Array.isArray(totalsRes[0]) ? totalsRes[0][0] : {}) ?? {}) as Record<
        string,
        unknown
      >;

      return {
        source: "mysql" as const,
        totalSearches: Number(totRow.totalSearches ?? 0),
        totalZeroResults: Number(totRow.totalZeroResults ?? 0),
        uniqueQueries: Number(totRow.uniqueQueries ?? 0),
        topSearches: topRows.map(r => ({
          query: String(r.normalizedQuery ?? ""),
          count: Number(r.searchCount ?? 0),
          zeroResultCount: Number(r.zeroResultCount ?? 0),
          lastResultCount: Number(r.lastResultCount ?? 0),
          lastSearchedAt: r.lastSearchedAt ? new Date(String(r.lastSearchedAt)).toISOString() : "",
        })),
        zeroResultSearches: zeroRows.map(r => ({
          query: String(r.normalizedQuery ?? ""),
          count: Number(r.searchCount ?? 0),
          zeroResultCount: Number(r.zeroResultCount ?? 0),
          lastResultCount: Number(r.lastResultCount ?? 0),
          lastSearchedAt: r.lastSearchedAt ? new Date(String(r.lastSearchedAt)).toISOString() : "",
        })),
      };
    } catch {
      /* fallback below */
    }
  }

  const all = Array.from(memoryFallbackLogs.values());
  return {
    source: "memory" as const,
    totalSearches: all.reduce((sum, x) => sum + x.count, 0),
    totalZeroResults: all.reduce((sum, x) => sum + x.zeroResultCount, 0),
    uniqueQueries: all.length,
    topSearches: [...all].sort((a, b) => b.count - a.count).slice(0, 20),
    zeroResultSearches: all
      .filter(x => x.zeroResultCount > 0)
      .sort((a, b) => b.zeroResultCount - a.zeroResultCount)
      .slice(0, 20),
  };
}
