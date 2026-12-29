import { Product } from "../drizzle/schema";
import { expandSearchTerms } from "../shared/catalog";
import { invokeLLM } from "./_core/llm";
import { getAllPublishedProducts } from "./db";

export interface ExtractedMachineInfo {
  brand: string;
  modelIdentifier: string;
  machineType: string;
  estimatedProcess: string;
  driveTypeHint: string;
  widthHintMm: number | null;
  plateReadable: boolean;
  ocrNotes: string;
  confidence: "high" | "medium" | "low";
}

export type MatchEvidenceStatus =
  | "exact_match"
  | "possible_matches"
  | "absent_with_similar"
  | "no_match"
  | "service_error";

export interface MatchedProductEntry {
  product: Product;
  score: number;
  matchedBy: string[];
  differences: string[];
}

export interface OutsideSupplierListing {
  supplierName: string;
  domain: string;
  productUrl: string;
  listingKind: "exact_search" | "manufacturer_directory";
  evidenceNote: string;
}

export interface PhotoMatchResult {
  status: MatchEvidenceStatus;
  headline: string;
  guidance: string;
  extracted: ExtractedMachineInfo;
  okobojiMatches: MatchedProductEntry[];
  outsideSuppliers: OutsideSupplierListing[];
  outsideSearchState: "not_needed" | "completed" | "timed_out" | "unavailable";
  latencyMs: number;
  privacyNotice: string;
}

const KNOWN_INDIAN_SUPPLIERS: Array<{
  processes: string[];
  supplierName: string;
  domain: string;
  searchUrlTemplate: (query: string) => string;
  note: string;
}> = [
  {
    processes: ["cutting", "binding", "creasing", "laminating", "punching"],
    supplierName: "IndiaMART Print Finishing Directory",
    domain: "dir.indiamart.com",
    searchUrlTemplate: q =>
      `https://dir.indiamart.com/search.mp?ss=${encodeURIComponent(q)}`,
    note: "Verified Indian industrial dealer directory search by confirmed model text only.",
  },
  {
    processes: ["cutting", "binding", "creasing", "laminating"],
    supplierName: "TradeIndia Printing Machinery",
    domain: "www.tradeindia.com",
    searchUrlTemplate: q =>
      `https://www.tradeindia.com/search.html?keyword=${encodeURIComponent(q)}`,
    note: "Indian B2B manufacturer & distributor listings — verify stock and warranty directly.",
  },
  {
    processes: ["cutting", "binding", "creasing", "laminating", "foil-stamping", "finishing"],
    supplierName: "PrintWeek India Machinery Index",
    domain: "www.printweek.in",
    searchUrlTemplate: q =>
      `https://www.printweek.in/search?q=${encodeURIComponent(q)}`,
    note: "Indian print-industry equipment specifications and dealer references.",
  },
];

function buildOutsideSupplierListings(
  extracted: ExtractedMachineInfo,
  simulateTimeout = false
): {
  listings: OutsideSupplierListing[];
  state: "completed" | "timed_out";
} {
  if (simulateTimeout) {
    return { listings: [], state: "timed_out" };
  }
  const queryParts = [
    extracted.brand && extracted.brand.toLowerCase() !== "unknown" ? extracted.brand : "",
    extracted.modelIdentifier,
    extracted.machineType,
  ].filter(Boolean);
  const queryText = queryParts.join(" ").trim() || "print finishing machine";

  const matched = KNOWN_INDIAN_SUPPLIERS.filter(
    s =>
      !extracted.estimatedProcess ||
      s.processes.includes(extracted.estimatedProcess.toLowerCase())
  );
  const source = matched.length > 0 ? matched : KNOWN_INDIAN_SUPPLIERS.slice(0, 2);

  return {
    state: "completed",
    listings: source.map(s => ({
      supplierName: s.supplierName,
      domain: s.domain,
      productUrl: s.searchUrlTemplate(queryText),
      listingKind: extracted.modelIdentifier ? "exact_search" : "manufacturer_directory",
      evidenceNote: `${s.note} Query sent: "${queryText}" (no photo shared).`,
    })),
  };
}

/**
 * Deterministic catalog matcher prioritizing verified identifiers (SKU, model suffix)
 * over visual/category similarity.
 */
export function matchCatalogByIdentifiers(
  allProducts: Product[],
  extracted: ExtractedMachineInfo,
  options?: { simulateExternalTimeout?: boolean }
): Omit<PhotoMatchResult, "latencyMs" | "privacyNotice"> {
  const modelClean = extracted.modelIdentifier.trim().toLowerCase();
  const brandClean = extracted.brand.trim().toLowerCase();
  const typeClean = extracted.machineType.trim().toLowerCase();
  const processClean = extracted.estimatedProcess.trim().toLowerCase();
  const driveClean = extracted.driveTypeHint.trim().toLowerCase();
  const typeTerms = typeClean ? expandSearchTerms(typeClean) : [];
  const typeWords = typeClean
    .split(/[^a-z0-9]+/)
    .filter(w => w.length >= 3 && !["machine", "paper", "auto", "automatic", "model"].includes(w));
  const allTypeTokens = Array.from(new Set([...typeTerms, ...typeWords]));

  const isForeignBrand =
    Boolean(brandClean) &&
    brandClean !== "unknown" &&
    !brandClean.includes("okoboji");

  const scored: MatchedProductEntry[] = [];
  const exactMatchedIds = new Set<number>();

  for (const p of allProducts) {
    let score = 0;
    const matchedBy: string[] = [];
    const differences: string[] = [];

    const sku = (p.sku ?? "").toLowerCase();
    const model = (p.modelName ?? "").toLowerCase();
    const name = p.name.toLowerCase();
    const hay = `${name} ${sku} ${model} ${p.categoryPath.toLowerCase()} ${(p.searchKeywords ?? "").toLowerCase()}`;

    // 1. Exact verified model/SKU identifier check
    if (modelClean.length >= 2) {
      const normalizedModelToken = modelClean.replace(/[^a-z0-9]/g, "");
      const skuNorm = sku.replace(/[^a-z0-9]/g, "");
      const modelNorm = model.replace(/[^a-z0-9]/g, "");
      const nameTokens = name.split(/[^a-z0-9]+/).filter(Boolean);

      if (
        !isForeignBrand &&
        (sku === modelClean ||
          model === modelClean ||
          (normalizedModelToken.length >= 3 &&
            (skuNorm === normalizedModelToken ||
              modelNorm.endsWith(normalizedModelToken) ||
              nameTokens.includes(normalizedModelToken))))
      ) {
        score += 100;
        exactMatchedIds.add(p.id);
        matchedBy.push(`Model identifier "${extracted.modelIdentifier}"`);
      } else if (!isForeignBrand && (name.includes(modelClean) || model.includes(modelClean))) {
        score += 75;
        matchedBy.push(`Partial model match "${extracted.modelIdentifier}"`);
      }
    }

    // 2. Process & machine type compatibility
    if (processClean && p.primaryProcess === processClean) {
      score += 28;
      matchedBy.push(`Process: ${p.primaryProcess}`);
    }
    if (allTypeTokens.some(t => hay.includes(t))) {
      score += 22;
      matchedBy.push(`Machine type: ${extracted.machineType}`);
    }

    // 3. Drive type & working width compatibility
    if (driveClean && p.driveType && p.driveType.toLowerCase().includes(driveClean)) {
      score += 14;
      matchedBy.push(`Drive: ${p.driveType}`);
    } else if (driveClean && p.driveType) {
      differences.push(`Okoboji model is ${p.driveType} (requested ${extracted.driveTypeHint})`);
    }

    if (extracted.widthHintMm && p.workingWidthMm) {
      const diff = Math.abs(p.workingWidthMm - extracted.widthHintMm);
      if (diff <= 30) {
        score += 18;
        matchedBy.push(`Working width ~${p.workingWidthMm}mm`);
      } else if (diff <= 100) {
        score += 8;
        differences.push(
          `Working width is ${p.workingWidthMm}mm vs requested ${extracted.widthHintMm}mm`
        );
      } else {
        differences.push(
          `Working width differs (${p.workingWidthMm}mm vs ${extracted.widthHintMm}mm)`
        );
      }
    }

    if (score >= 22) {
      scored.push({ product: p, score, matchedBy, differences });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 6);

  // Evidence classification per Paper Studio spec (Section 08)
  const exactCandidates = top.filter(m => exactMatchedIds.has(m.product.id));
  if (exactCandidates.length === 1 && !isForeignBrand) {
    const exact = exactCandidates[0];
    return {
      status: "exact_match",
      headline: "Exact model on Okoboji",
      guidance: `Matched verified identifier (${exact.matchedBy.join(", ")}). Stock and buying options are shown separately on the machine card.`,
      extracted,
      okobojiMatches: [exact, ...top.filter(m => m.product.id !== exact.product.id).slice(0, 3)],
      outsideSuppliers: [],
      outsideSearchState: "not_needed",
    };
  }

  // Confirmed foreign or absent model after a successful identification -> Similar on Okoboji + Outside suppliers
  const hasConfirmedAbsentModel =
    Boolean(modelClean) &&
    (isForeignBrand || (extracted.plateReadable && exactCandidates.length === 0 && (top[0]?.score ?? 0) < 75));

  if (hasConfirmedAbsentModel) {
    const ext = buildOutsideSupplierListings(extracted, options?.simulateExternalTimeout);
    return {
      status: "absent_with_similar",
      headline: "Similar machines on Okoboji",
      guidance:
        top.length > 0
          ? `"${[extracted.brand, extracted.modelIdentifier].filter(Boolean).join(" ")}" is not listed in Okoboji's current catalog. Review comparable Okoboji machines below, ask Okoboji to source the exact model, or inspect outside Indian supplier directories separately.`
          : `"${[extracted.brand, extracted.modelIdentifier].filter(Boolean).join(" ")}" was not found in Okoboji's catalog. You can ask Okoboji to source it or explore outside Indian supplier directories.`,
      extracted,
      okobojiMatches: top.slice(0, 4),
      outsideSuppliers: ext.listings,
      outsideSearchState: ext.state,
    };
  }

  if (top.length > 0) {
    return {
      status: "possible_matches",
      headline: "Possible matches",
      guidance: extracted.plateReadable
        ? "Multiple Okoboji models share these traits. Confirm or edit the model number above to narrow to an exact match."
        : "Model plate text was not clearly readable. Add a closer photo of the model plate or specify working width / drive type to confirm the exact machine.",
      extracted,
      okobojiMatches: top.slice(0, 6),
      outsideSuppliers: [],
      outsideSearchState: "not_needed",
    };
  }

  return {
    status: "no_match",
    headline: "No matching machine found",
    guidance:
      "We could not match this photo to a machine in Okoboji's catalog. Try a clearer front view plus the model plate, or enter the brand and model number manually.",
    extracted,
    okobojiMatches: [],
    outsideSuppliers: [],
    outsideSearchState: "not_needed",
  };
}

/**
 * Analyze uploaded machine photo (and optional model-plate closeup) via Vision LLM + OCR
 * without logging image data or sending photos to outside providers.
 */
export async function analyzeMachinePhotos(params: {
  primaryImageDataUrl?: string;
  labelImageDataUrl?: string;
  manualBrand?: string;
  manualModel?: string;
  manualMachineType?: string;
  manualWidthMm?: number;
  simulateExternalTimeout?: boolean;
}): Promise<PhotoMatchResult> {
  const startedAt = Date.now();
  const privacyNotice =
    "Location metadata was stripped before upload. Photos are processed in memory only, excluded from logs/training, and never sent to outside suppliers.";

  const allProducts = await getAllPublishedProducts();

  // If user is refining via manual/edited fields without new vision call
  if (!params.primaryImageDataUrl && !params.labelImageDataUrl) {
    const manualModel = (params.manualModel ?? "").trim();
    const manualBrand = (params.manualBrand ?? "").trim();
    const manualType = (params.manualMachineType ?? "").trim();
    const lowerType = `${manualType} ${manualModel}`.toLowerCase();
    let estimatedProcess = "";
    if (/cut|cutter|cutting|guillotine|trimmer|corner|visiting/.test(lowerType))
      estimatedProcess = "cutting";
    else if (/bind|binder|binding|wiro|spiral|glue|comb/.test(lowerType))
      estimatedProcess = "binding";
    else if (/creas|perforat|half.?cut|scor/.test(lowerType)) estimatedProcess = "creasing";
    else if (/laminat|pouch/.test(lowerType)) estimatedProcess = "laminating";
    else if (/punch|eyelet|stapler/.test(lowerType)) estimatedProcess = "punching";
    else if (/foil|stamp|emboss|uv/.test(lowerType)) estimatedProcess = "foil-stamping";

    const extracted: ExtractedMachineInfo = {
      brand: manualBrand || "Okoboji",
      modelIdentifier: manualModel,
      machineType: manualType,
      estimatedProcess,
      driveTypeHint: /hydraulic/i.test(lowerType)
        ? "Hydraulic"
        : /pneumatic/i.test(lowerType)
          ? "Pneumatic"
          : /manual/i.test(lowerType)
            ? "Manual"
            : /electric|digital|auto/i.test(lowerType)
              ? "Electric"
              : "",
      widthHintMm: params.manualWidthMm ?? null,
      plateReadable: Boolean(manualModel),
      ocrNotes: "Evaluated from buyer-confirmed brand/model fields.",
      confidence: manualModel ? "high" : "medium",
    };

    const match = matchCatalogByIdentifiers(allProducts, extracted, {
      simulateExternalTimeout: params.simulateExternalTimeout,
    });
    return {
      ...match,
      latencyMs: Date.now() - startedAt,
      privacyNotice,
    };
  }

  // Validate image data URLs (format + size)
  const validateDataUrl = (url: string) => {
    if (!/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(url)) {
      throw new Error("Unsupported image format. Please upload PNG, JPG, or WebP.");
    }
    const approxBytes = (url.length * 3) / 4;
    if (approxBytes > 9 * 1024 * 1024) {
      throw new Error("Image exceeds the 8 MB upload limit.");
    }
  };

  if (params.primaryImageDataUrl) validateDataUrl(params.primaryImageDataUrl);
  if (params.labelImageDataUrl) validateDataUrl(params.labelImageDataUrl);

  try {
    const contentParts: Array<
      { type: "text"; text: string } | { type: "image_url"; image_url: { url: string; detail: "high" } }
    > = [
      {
        type: "text",
        text: `Inspect these print-finishing machine photo(s) carefully. Read any visible brand name, model number, SKU, or specification plate text (OCR). Identify the machine category (one of: cutting, binding, creasing, laminating, punching, foil-stamping, id-card, sublimation, badge-making, finishing), drive type (Manual, Electric, Hydraulic, Pneumatic, Automatic, or empty), and approximate working width in mm if visible or printed. Never guess an exact model number if the plate is unreadable—set plateReadable to false and modelIdentifier to "".`,
      },
    ];

    if (params.primaryImageDataUrl) {
      contentParts.push({
        type: "image_url",
        image_url: { url: params.primaryImageDataUrl, detail: "high" },
      });
    }
    if (params.labelImageDataUrl) {
      contentParts.push({
        type: "image_url",
        image_url: { url: params.labelImageDataUrl, detail: "high" },
      });
    }

    const llmRes = await invokeLLM({
      messages: [
        {
          role: "system",
          content:
            "You are a precision print-finishing equipment identification and model-plate OCR assistant for Okoboji Paper Studio. Return strictly structured JSON.",
        },
        {
          role: "user",
          content: contentParts,
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "machine_photo_identification",
          strict: true,
          schema: {
            type: "object",
            properties: {
              brand: { type: "string" },
              modelIdentifier: { type: "string" },
              machineType: { type: "string" },
              estimatedProcess: { type: "string" },
              driveTypeHint: { type: "string" },
              widthHintMm: { type: ["integer", "null"] },
              plateReadable: { type: "boolean" },
              ocrNotes: { type: "string" },
              confidence: { type: "string", enum: ["high", "medium", "low"] },
            },
            required: [
              "brand",
              "modelIdentifier",
              "machineType",
              "estimatedProcess",
              "driveTypeHint",
              "widthHintMm",
              "plateReadable",
              "ocrNotes",
              "confidence",
            ],
            additionalProperties: false,
          },
        },
      },
    });

    const rawText = llmRes.choices?.[0]?.message?.content;
    const parsed = JSON.parse(
      typeof rawText === "string" ? rawText : "{}"
    ) as ExtractedMachineInfo;

    const extracted: ExtractedMachineInfo = {
      brand: (params.manualBrand?.trim() || parsed.brand || "").trim(),
      modelIdentifier: (params.manualModel?.trim() || parsed.modelIdentifier || "").trim(),
      machineType: (params.manualMachineType?.trim() || parsed.machineType || "").trim(),
      estimatedProcess: (parsed.estimatedProcess || "").trim().toLowerCase(),
      driveTypeHint: (parsed.driveTypeHint || "").trim(),
      widthHintMm: params.manualWidthMm ?? parsed.widthHintMm ?? null,
      plateReadable: Boolean(parsed.plateReadable || params.manualModel?.trim()),
      ocrNotes: parsed.ocrNotes || "",
      confidence: parsed.confidence || "medium",
    };

    const match = matchCatalogByIdentifiers(allProducts, extracted, {
      simulateExternalTimeout: params.simulateExternalTimeout,
    });

    return {
      ...match,
      latencyMs: Date.now() - startedAt,
      privacyNotice,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Vision identification service unavailable";
    return {
      status: "service_error",
      headline: "Photo service temporarily unavailable",
      guidance: `${errMsg}. You can retry with another photo or enter the brand and model number manually below.`,
      extracted: {
        brand: params.manualBrand ?? "",
        modelIdentifier: params.manualModel ?? "",
        machineType: params.manualMachineType ?? "",
        estimatedProcess: "",
        driveTypeHint: "",
        widthHintMm: params.manualWidthMm ?? null,
        plateReadable: false,
        ocrNotes: "Automatic visual recognition failed; manual entry remains available.",
        confidence: "low",
      },
      okobojiMatches: [],
      outsideSuppliers: [],
      outsideSearchState: "unavailable",
      latencyMs: Date.now() - startedAt,
      privacyNotice,
    };
  }
}
