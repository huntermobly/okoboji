export type PrimaryProcessSlug =
  | "cutting"
  | "binding"
  | "creasing"
  | "laminating"
  | "punching"
  | "foil-stamping"
  | "id-card"
  | "sublimation"
  | "badge-making"
  | "finishing";

export interface ProcessDefinition {
  slug: PrimaryProcessSlug;
  label: string;
  shortLabel: string;
  description: string;
  featuredWpId?: number;
  featuredLocalPng?: string;
}

export const PRIMARY_FOUR_PROCESSES: ProcessDefinition[] = [
  {
    slug: "cutting",
    label: "Cutting",
    shortLabel: "Paper cutters",
    description: "Programmable hydraulic, digital electric, ream, rotary, corner and visiting card cutters.",
    featuredWpId: 2740,
    featuredLocalPng: "/images/featured/cutting-520h.png",
  },
  {
    slug: "binding",
    label: "Binding",
    shortLabel: "Book & wiro binders",
    description: "Automatic perfect glue binders, spiral & wiro punching/closing units, and tube binders.",
    featuredWpId: 2786,
    featuredLocalPng: "/images/featured/binding-60br.png",
  },
  {
    slug: "creasing",
    label: "Creasing",
    shortLabel: "Creasing & perforation",
    description: "Auto-pickup digital creasers, rotary electric creasing/perforation and manual half-cutters.",
    featuredWpId: 2739,
    featuredLocalPng: "/images/featured/creasing-k330c.png",
  },
  {
    slug: "laminating",
    label: "Laminating",
    shortLabel: "Thermal & cold laminators",
    description: "AutoSnap thermal roll laminators, wide-format 63-inch cold/warm laminators and pouch units.",
    featuredWpId: 2747,
    featuredLocalPng: "/images/featured/laminating-520.png",
  },
];

export const ALL_PROCESSES: ProcessDefinition[] = [
  ...PRIMARY_FOUR_PROCESSES,
  {
    slug: "punching",
    label: "Punching & Eyelets",
    shortLabel: "Hole & slot punches",
    description: "Heavy-duty hole punches, slot punches, eyelet machines and electric staplers.",
  },
  {
    slug: "foil-stamping",
    label: "Foil Stamping",
    shortLabel: "Digital & hot foil",
    description: "Digital foil printers, ribbon foil printers and hot foil stamping presses.",
  },
  {
    slug: "id-card",
    label: "ID Cards",
    shortLabel: "Card cutters & fusing",
    description: "ID card die cutters, fusing machines and rounded corner tools.",
  },
  {
    slug: "sublimation",
    label: "Heat Press",
    shortLabel: "Sublimation presses",
    description: "Flat, auto-open, swing, combo, 3D vacuum and mug sublimation heat presses.",
  },
  {
    slug: "badge-making",
    label: "Badge Making",
    shortLabel: "Badge presses & moulds",
    description: "Button badge makers, circular die cutters and interchangeable badge moulds.",
  },
  {
    slug: "finishing",
    label: "Box & Specialty",
    shortLabel: "Rigid box & gluing",
    description: "Rigid box grooving/wrapping, gluing machines, index cutting and laser units.",
  },
];

export interface JobWorkflow {
  slug: "cards" | "books" | "brochures" | "labels";
  title: string;
  subtitle: string;
  processes: string[];
  queryHint: string;
}

export const SHOP_BY_JOBS: JobWorkflow[] = [
  {
    slug: "cards",
    title: "Business & ID cards",
    subtitle: "Visiting card slitters, PVC die cutters, corner rounders & slot punches.",
    processes: ["cutting", "id-card", "punching"],
    queryHint: "card",
  },
  {
    slug: "books",
    title: "Books & manuals",
    subtitle: "Hydraulic guillotine trimmers, A3 perfect glue binders & electric wiro systems.",
    processes: ["binding", "cutting"],
    queryHint: "binder",
  },
  {
    slug: "brochures",
    title: "Brochures & covers",
    subtitle: "Auto-feed creasers, perforation rollers, thermal laminators & digital foil.",
    processes: ["creasing", "laminating", "foil-stamping"],
    queryHint: "creaser",
  },
  {
    slug: "labels",
    title: "Labels, stickers & boxes",
    subtitle: "Half-cut creasers, cold/thermal roll laminators, foil & rigid box finishing.",
    processes: ["creasing", "laminating", "finishing"],
    queryHint: "half cut",
  },
];

/**
 * Format whole Indian Rupees using Indian digit grouping (e.g. ₹3,25,000).
 */
export function formatInr(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount) || amount <= 0) {
    return "Request quote";
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

/**
 * Ordinary print-industry synonyms so Indian print-shop buyers find matching machines.
 */
export const SEARCH_SYNONYM_GROUPS: string[][] = [
  ["visiting card", "business card", "name card", "vc cutter"],
  ["guillotine", "paper cutter", "ream cutter", "trimmer", "shearing"],
  ["perfect binder", "glue binder", "book binder", "book binding", "thermal binding"],
  ["wiro", "wire-o", "spiral", "comb binder", "coil binder"],
  ["creaser", "creasing", "scoring", "half cut", "half-cut", "perforation", "perforator"],
  ["laminator", "lamination", "thermal roll", "cold roll", "pouch laminator"],
  ["corner cutter", "corner rounder", "round corner", "radius cutter"],
  ["foil", "gold foil", "hot stamping", "digital foil", "ribbon printer"],
  ["id card", "pvc card", "lanyard slot", "badge"],
  ["heat press", "sublimation", "t-shirt press", "mug press"],
  ["eyelet", "grommet", "rivet"],
  ["cardstock", "card stock", "thick paper", "heavy paper", "300gsm", "350gsm", "board"],
  ["a4", "letter", "210mm", "297mm"],
  ["a3", "sra3", "13x19", "330mm", "450mm", "tabloid"],
  ["gsm", "paper weight", "thickness", "stock weight"],
  ["wedding stationery", "invitation", "greeting card", "letterpress", "watercolor paper"],
];

export function expandSearchTerms(rawQuery: string): string[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const terms = new Set<string>([q]);
  for (const group of SEARCH_SYNONYM_GROUPS) {
    if (group.some(term => q.includes(term) || term.includes(q))) {
      for (const term of group) terms.add(term);
    }
  }
  return Array.from(terms);
}

export type BuyActionKind =
  | "add_to_cart"
  | "request_quote"
  | "ask_availability"
  | "ask_sourcing";

export function resolveBuyAction(product: {
  stockStatus: string;
  salePriceInr?: number | null;
  regularPriceInr?: number | null;
}): {
  kind: BuyActionKind;
  label: string;
  canPurchase: boolean;
  displayPrice: number | null;
} {
  const effectivePrice =
    product.salePriceInr && product.salePriceInr > 0
      ? product.salePriceInr
      : product.regularPriceInr && product.regularPriceInr > 0
        ? product.regularPriceInr
        : null;

  if (product.stockStatus === "unavailable") {
    return {
      kind: "ask_availability",
      label: "Ask about availability",
      canPurchase: false,
      displayPrice: effectivePrice,
    };
  }
  if (product.stockStatus === "backorder") {
    return {
      kind: "ask_availability",
      label: "Ask about availability",
      canPurchase: false,
      displayPrice: effectivePrice,
    };
  }
  if (product.stockStatus === "quote_only" || !effectivePrice) {
    return {
      kind: "request_quote",
      label: "Request quote",
      canPurchase: false,
      displayPrice: null,
    };
  }
  return {
    kind: "add_to_cart",
    label: "Add to cart",
    canPurchase: true,
    displayPrice: effectivePrice,
  };
}

export const OKOBOJI_VERIFIED_CONTACT = {
  whatsappDisplay: "+91 76765 27700",
  whatsappRaw: "7676527700",
  showroomLabel: "Visit Our Showroom",
  showroomMapUrl: "https://maps.app.goo.gl/ecjn6gAi1dPR7e78A",
  brandLogoUrl: "/images/okoboji-logo.png",
} as const;
