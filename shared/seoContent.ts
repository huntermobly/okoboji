import type { Product, ProductFaq } from "../drizzle/schema";
import {
  ALL_PROCESSES,
  formatInr,
  OKOBOJI_VERIFIED_CONTACT,
  type ProcessDefinition,
  resolveBuyAction,
} from "./catalog";

export const OKOBOJI_BRAND = {
  name: "Okoboji Paper Studio",
  legalName: "Okoboji Paper Studio — Commercial Print-Finishing Machinery",
  tagline: "Precision Print-Finishing Machinery for Commercial Print Shops & Paper Studios",
  description:
    "Okoboji Paper Studio supplies 224 verified commercial print-finishing machines including hydraulic paper cutters, perfect book binders, digital creasers, thermal and cold laminators, foil stampers, and specialty paper finishing systems.",
  authorName: "Okoboji Technical Engineering Desk",
  authorRole: "Print-Finishing Equipment Specialists",
  currency: "INR",
  country: "IN",
  phoneDisplay: OKOBOJI_VERIFIED_CONTACT.whatsappDisplay,
  phoneE164: "+91-76765-27700",
  whatsappRaw: OKOBOJI_VERIFIED_CONTACT.whatsappRaw,
  showroomMapUrl: OKOBOJI_VERIFIED_CONTACT.showroomMapUrl,
  logoPath: OKOBOJI_VERIFIED_CONTACT.brandLogoUrl,
  sameAs: [OKOBOJI_VERIFIED_CONTACT.showroomMapUrl],
  shippingPolicySummary:
    "Pan-India commercial freight dispatch with crated machinery handling and optional transit insurance confirmed on formal invoice.",
  returnPolicySummary:
    "7-day DOA/transit-damage inspection window and dedicated technical service, replacement blades, dies, and spare parts support.",
  foundedNote:
    "Catalog verified directly from Okoboji showroom specifications with live WhatsApp video demonstrations before dispatch.",
} as const;

export interface EditorialGuide {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  category: string;
  author: string;
  authorRole: string;
  datePublished: string;
  dateModified: string;
  readTimeMinutes: number;
  directAnswer: string;
  summaryPoints: string[];
  comparisonTable: {
    caption: string;
    headers: string[];
    rows: string[][];
  };
  sections: Array<{
    heading: string;
    body: string;
  }>;
  howToSteps: Array<{
    name: string;
    text: string;
  }>;
  faqs: ProductFaq[];
  relatedProcesses: string[];
}

export const EDITORIAL_GUIDES: EditorialGuide[] = [
  {
    slug: "choosing-paper-cutter-width-and-drive",
    title: "How to Choose a Commercial Paper Cutter: Width, Stack Height & Drive Type",
    metaTitle: "Paper Cutter Buying Guide: Width & Drive | Okoboji",
    metaDescription:
      "Compare manual ream, electric, and hydraulic guillotine paper cutters by working width (330mm to 670mm), stack thickness, and daily print-shop volume.",
    keywords: [
      "paper cutter guide",
      "hydraulic paper cutter",
      "guillotine trimmer",
      "cutting width mm",
      "okoboji cutters",
    ],
    category: "Cutting Machinery",
    author: OKOBOJI_BRAND.authorName,
    authorRole: OKOBOJI_BRAND.authorRole,
    datePublished: "2026-01-15",
    dateModified: "2026-12-10",
    readTimeMinutes: 6,
    directAnswer:
      "Choose a paper cutter with at least 20–30 mm more cutting width than your largest untrimmed press sheet: 450–480 mm electric cutters handle SRA3 digital sheets, while 520–670 mm hydraulic guillotines are built for high-volume book blocks and heavy 350–450 GSM cardstock.",
    summaryPoints: [
      "Measure your largest untrimmed sheet diagonal or long edge before selecting working width (450 mm, 480 mm, 520 mm, or 670 mm).",
      "Programmable hydraulic clamping prevents top-sheet draw on glossy coated paper, laminated covers, and thick book blocks.",
      "Infrared optical safety curtains and dual-hand cut switches are essential for commercial operator safety.",
    ],
    comparisonTable: {
      caption: "Commercial Paper Cutter Drive Types Compared",
      headers: ["Drive Type", "Typical Width", "Best Stock & Volume", "Clamp Pressure"],
      rows: [
        ["Manual Ream / Stack", "300–430 mm", "Copy shops, A4/A3 light stacks (up to 40 mm)", "Manual lever/wheel"],
        ["Electric Programmable", "450–490 mm", "Digital print shops, SRA3 brochures & cards", "Motorized clamp"],
        ["Hydraulic Guillotine", "520–670+ mm", "Book binders, heavy cardstock, 80 mm stacks", "Adjustable hydraulic"],
      ],
    },
    sections: [
      {
        heading: "Matching Cutting Width to Press Sheet Format",
        body: "Digital production presses commonly print on SRA3 (320 × 450 mm) or 13 × 19 inch (330 × 483 mm) stock. While a 450 mm cutter trims the short edge of SRA3, stepping up to a 520 mm hydraulic paper cutter lets operators rotate full 13 × 19 inch sheets without splitting lifts, cutting finishing time nearly in half.",
      },
      {
        heading: "Why Clamp Control Matters on Coated & Laminated Stock",
        body: "Glossy art paper and thermal-laminated book covers tend to slip under low clamping force, producing angled bottom sheets. Hydraulic cutters allow operators to dial clamp pressure down for soft textured cotton paper and up for dense coated reams.",
      },
      {
        heading: "Blade Care, Cutting Sticks & Preventive Maintenance",
        body: "Rotate or flip the polyurethane cutting stick whenever the bottom sheet shows incomplete trimming. Keep a spare sharpened HSS or carbide-inlaid blade on hand so production never pauses during blade regrinding.",
      },
    ],
    howToSteps: [
      {
        name: "Confirm maximum untrimmed sheet size",
        text: "Measure the longest edge of your press sheets (A4, A3, SRA3, or 13x19 inch) and add 20–30 mm clearance.",
      },
      {
        name: "Estimate daily ream and book-block volume",
        text: "Select manual for intermittent A4/A3 trimming, electric for daily SRA3 digital jobs, or hydraulic for continuous book and cardstock production.",
      },
      {
        name: "Verify workshop door width and electrical supply",
        text: "Check machine footprint (mm), net weight (kg), and single-phase vs. three-phase power specs before delivery.",
      },
      {
        name: "Request a live cutting demo on your stock",
        text: "Schedule a WhatsApp video demo with Okoboji to verify cut squareness and clamp marks on your actual paper weight.",
      },
    ],
    faqs: [
      {
        q: "What cutting width do I need for 13 × 19 inch digital print sheets?",
        a: "A 520 mm paper cutter comfortably accommodates the 483 mm long edge of 13 × 19 inch sheets with room for joggers and trim margins.",
      },
      {
        q: "What is the difference between electric and hydraulic paper cutters?",
        a: "Electric cutters use motorized gears for both clamp and blade, suited for medium runs; hydraulic cutters use pressurized oil cylinders for smoother, stronger clamping and cleaner cuts through 60–80 mm stacks of heavy cardstock.",
      },
      {
        q: "Can a paper cutter trim laminated wedding invitations without cracking?",
        a: "Yes—use a sharp blade, moderate hydraulic clamp pressure, and place a sacrificial chipboard sheet on top of laminated stock to eliminate clamp marks.",
      },
      {
        q: "How often should guillotine blades be sharpened?",
        a: "Under normal commercial print-shop use on coated and uncoated paper, HSS blades typically require sharpening every 3,000–5,000 cuts, or sooner when trimming abrasive cardstock.",
      },
    ],
    relatedProcesses: ["cutting", "creasing", "binding"],
  },
  {
    slug: "cardstock-gsm-creasing-and-scoring-guide",
    title: "Paper Weight (GSM), Cardstock vs. Text Paper & Creasing Without Cracking",
    metaTitle: "Paper Weight GSM & Cardstock Creasing Guide | Okoboji",
    metaDescription:
      "Learn when paper switches from text stock to cardstock (170–400 GSM), why digital toner cracks on folds, and how channel creasing prevents fiber splitting.",
    keywords: [
      "paper weight gsm",
      "cardstock vs text paper",
      "digital creasing machine",
      "prevent toner cracking",
      "scoring cardstock",
    ],
    category: "Paper & Creasing",
    author: OKOBOJI_BRAND.authorName,
    authorRole: OKOBOJI_BRAND.authorRole,
    datePublished: "2026-01-22",
    dateModified: "2026-12-10",
    readTimeMinutes: 5,
    directAnswer:
      "Text paper ranges from 70 to 150 GSM and folds cleanly without creasing, while cardstock starts at 170–200 GSM and extends past 350–400 GSM. Any digitally printed or coated stock above 170 GSM requires a blade-and-matrix channel creaser rather than a rotary score wheel to prevent toner cracking.",
    summaryPoints: [
      "Text paper (80–150 GSM) is used for book interiors, letterheads, and flyers; cover/cardstock (200–400 GSM) is used for book covers, wedding stationery, menus, and visiting cards.",
      "Digital laser/toner prints fuse brittle toner on the surface—impact channel creasing stretches fibers smoothly instead of cutting them.",
      "Auto-pickup electric creasers handle both full creasing and micro-perforation for tear-off vouchers, tickets, and RSVP cards.",
    ],
    comparisonTable: {
      caption: "Paper Weight (GSM) Reference for Print Finishing",
      headers: ["Weight (GSM)", "Classification", "Common Applications", "Recommended Finishing"],
      rows: [
        ["70–100 GSM", "Text / Bond", "Book interiors, manuals, invoices", "Guillotine cutting, perfect or wiro binding"],
        ["120–170 GSM", "Heavy Text / Brochure", "Tri-fold brochures, catalog inner pages", "Rotary scoring or light channel crease"],
        ["200–300 GSM", "Light–Medium Cardstock", "Book covers, greeting cards, menus", "Channel creasing + thermal lamination"],
        ["300–450 GSM", "Heavy Cardstock / Board", "Visiting cards, wedding invites, rigid boxes", "Impact creasing, VC slitting, foil stamping"],
      ],
    },
    sections: [
      {
        heading: "Cardstock vs. Text Paper: Grain Direction Matters",
        body: "Always fold parallel to the paper grain whenever possible. When digital press sheet layouts force a cross-grain fold on 250–350 GSM coated cardstock, an impact bar creaser with a matched matrix channel compresses a clean hinge that folds flat without exposing white paper core.",
      },
      {
        heading: "Impact Channel Creasing vs. Rotary Scoring",
        body: "Rotary wheels are fast for uncoated light brochures and perforation lines, whereas blade-and-anvil impact creasers excel on digital toner solids, laminated book covers, and heavy wedding stationery where zero cracking is mandatory.",
      },
      {
        heading: "Combining Half-Cut Sticker Slitting & Perforation",
        body: "Modern multi-function creasing machines accept modular perforation and half-cut (kiss-cut) blades, allowing label and sticker studios to crease folders, perforate tear stubs, and kiss-cut adhesive sheets on a single compact benchtop unit.",
      },
    ],
    howToSteps: [
      {
        name: "Check stock GSM and coating",
        text: "Identify whether the sheet is uncoated text (<170 GSM), coated cardstock (200–350 GSM), or laminated board.",
      },
      {
        name: "Select matrix width for the paper caliper",
        text: "Use a narrower channel for 170–250 GSM stock and a wider channel for 300–400 GSM laminated covers.",
      },
      {
        name: "Run one test sheet and fold against the bead",
        text: "Fold so the raised crease bead sits on the inside of the fold—this relieves outer-surface tension and stops cracking.",
      },
    ],
    faqs: [
      {
        q: "At what GSM should I start creasing paper before folding?",
        a: "Start creasing at 170 GSM for coated or digitally printed sheets, and at 200 GSM for uncoated stock.",
      },
      {
        q: "What is the difference between cardstock and text paper?",
        a: "Text paper is flexible 70–150 GSM stock designed for interior pages and flyers, whereas cardstock (cover stock) is stiff 200–450 GSM paper built for covers, visiting cards, invitations, and packaging.",
      },
      {
        q: "Which side of a crease should face the inside of the fold?",
        a: "Always fold toward the raised ridge (bead) so the ridge sits inside the fold, preventing outer coating and toner from splitting.",
      },
      {
        q: "Can one creasing machine also do perforation and sticker half-cutting?",
        a: "Yes—Okoboji electric rotary and auto-feed creasers support interchangeable creasing, perforation, and half-cut (kiss-cut) tool heads.",
      },
    ],
    relatedProcesses: ["creasing", "laminating", "cutting"],
  },
  {
    slug: "perfect-binding-vs-wiro-spiral-book-finishing",
    title: "Perfect Glue Binding vs. Wiro & Spiral Binding: Choosing the Right Book Binder",
    metaTitle: "Perfect Binding vs Wiro & Spiral Binding Guide | Okoboji",
    metaDescription:
      "Compare EVA hot-melt perfect book binders against electric wiro and spiral punching systems for manuals, notebooks, annual reports, and short-run books.",
    keywords: [
      "perfect binding machine",
      "wiro binding",
      "spiral book binder",
      "glue binder",
      "book finishing equipment",
    ],
    category: "Binding Systems",
    author: OKOBOJI_BRAND.authorName,
    authorRole: OKOBOJI_BRAND.authorRole,
    datePublished: "2026-02-04",
    dateModified: "2026-12-10",
    readTimeMinutes: 5,
    directAnswer:
      "Choose an EVA hot-melt perfect binder for square-spine books, catalogs, and annual reports from 40 to 500+ pages that need printable spines. Choose electric wiro or spiral binding for workbooks, calendars, and manuals that must open 360 degrees and lie completely flat on a desk.",
    summaryPoints: [
      "Automatic perfect binders mill and notch spine edges before applying hot-melt glue and clamping wrap-around covers in seconds.",
      "Electric wiro punch-and-close machines deliver consistent 3:1 or 2:1 wire loops for diaries, desk calendars, and training manuals.",
      "Always pair perfect binding with a guillotine paper cutter to trim head, foot, and fore-edge cleanly after glue sets.",
    ],
    comparisonTable: {
      caption: "Commercial Book Binding Methods Compared",
      headers: ["Binding Type", "Spine Finish", "Lay-Flat Ability", "Ideal Products"],
      rows: [
        ["Perfect Glue Binding", "Printable square spine", "Standard book opening", "Paperbacks, catalogs, reports, magazines"],
        ["Wiro (Wire-O) Binding", "Twin-loop metal wire", "Full 360° lay-flat", "Diaries, calendars, proposals, cookbooks"],
        ["Spiral / Coil Binding", "Flexible plastic coil", "Full 360° lay-flat", "Training manuals, student notebooks"],
      ],
    },
    sections: [
      {
        heading: "Spine Milling & Glue Temperature Control",
        body: "Strong perfect binding relies on clean spine roughing (milling + notching) so hot-melt EVA adhesive penetrates paper fibers—especially on coated art stock. Desktop and floor-standing Okoboji binders include built-in milling cutters and side-gluing rollers for durable square spines.",
      },
      {
        heading: "When Wiro & Spiral Punching Wins",
        body: "For short-run corporate presentations, desk calendars, and technical workbooks, electric wiro punching machines eliminate glue warm-up time and let operators switch sheet thicknesses rapidly with selectable disengageable punch pins.",
      },
    ],
    howToSteps: [
      {
        name: "Decide between square printable spine or lay-flat usability",
        text: "Use perfect binding for retail books and catalogs; use wiro or spiral for workbooks and calendars.",
      },
      {
        name: "Check maximum book length and spine thickness",
        text: "Confirm whether your work is A4 portrait (320 mm spine) or A3 landscape (420–450 mm spine) and verify max thickness (up to 40–60 mm).",
      },
      {
        name: "Pair with creasing and three-side trimming",
        text: "Crease cover hinges before clamping on a perfect binder, then three-side trim on a guillotine cutter after cooling.",
      },
    ],
    faqs: [
      {
        q: "How long does a perfect binding machine take to heat up?",
        a: "Commercial EVA hot-melt perfect binders typically reach operating temperature (150–170°C) in 20–30 minutes.",
      },
      {
        q: "Can perfect binders bind glossy coated art paper?",
        a: "Yes, provided the machine has a spine milling and notching cutter so hot-melt glue anchors into the paper fibers, and cover stock is properly creased.",
      },
      {
        q: "What pitch is used for wiro binding?",
        a: "3:1 pitch (3 holes per inch) is used for thinner books up to ~120 sheets; 2:1 pitch (2 holes per inch) is used for thicker diaries and manuals.",
      },
      {
        q: "Do I need a guillotine cutter alongside a perfect binder?",
        a: "Yes—trimming the top, bottom, and fore-edge after binding gives every book a flush, commercial square finish.",
      },
    ],
    relatedProcesses: ["binding", "cutting", "creasing"],
  },
  {
    slug: "thermal-vs-cold-roll-lamination-guide",
    title: "Thermal vs. Cold Roll Lamination for Stationery, Menus, Covers & Wide Format",
    metaTitle: "Thermal vs Cold Roll Laminator Guide | Okoboji",
    metaDescription:
      "Understand thermal BOPP roll laminators vs. cold wide-format laminators, anti-curl rollers, velvet matte films, and single vs. double-sided lamination.",
    keywords: [
      "thermal roll laminator",
      "cold laminator",
      "bopp lamination",
      "anti curl laminator",
      "wedding stationery lamination",
    ],
    category: "Lamination",
    author: OKOBOJI_BRAND.authorName,
    authorRole: OKOBOJI_BRAND.authorRole,
    datePublished: "2026-02-18",
    dateModified: "2026-12-10",
    readTimeMinutes: 5,
    directAnswer:
      "Thermal roll laminators use heated rollers with BOPP thermal film (matte, gloss, or soft-touch velvet) for book covers, wedding stationery, visiting cards, and packaging at the lowest cost per sheet. Cold roll laminators apply pressure-sensitive adhesive film without heat for heat-sensitive vinyls, large-format posters, and mounting boards.",
    summaryPoints: [
      "Single-sided thermal roll laminators with an anti-curl bar keep 250–350 GSM book covers and wedding invites perfectly flat.",
      "Auto-feed & AutoSnap thermal laminators burst laminated sheets automatically, removing manual hand-cutting bottlenecks.",
      "Wide-format 63-inch (1600 mm) cold/warm laminators handle signage vinyl, photo mounts, and architectural prints.",
    ],
    comparisonTable: {
      caption: "Thermal vs. Cold Lamination Equipment Comparison",
      headers: ["Method", "Working Width", "Film Type", "Best Use Cases"],
      rows: [
        ["Thermal Roll (Auto/Manual)", "350–520 mm", "BOPP gloss, matte, velvet thermal", "Book covers, menus, invites, visiting cards"],
        ["Cold / Warm Wide Format", "1300–1600 mm", "Pressure-sensitive cold vinyl film", "Signage, vinyl graphics, foam-board mounting"],
        ["Pouch Laminator", "230–330 mm (A4/A3)", "Sealed PET lamination pouches", "ID cards, certificates, office documents"],
      ],
    },
    sections: [
      {
        heading: "Preventing Curl on Single-Sided Laminated Covers",
        body: "When only the printed side of a 300 GSM cover is laminated, film tension pulls the sheet upward as it cools. Choose a thermal roll laminator equipped with an adjustable de-curling bar so laminated book covers and invitations exit flat and ready for creasing.",
      },
      {
        heading: "Velvet Soft-Touch Lamination + Digital Foil Workflow",
        body: "Soft-touch matte BOPP lamination followed by sleek digital gold or silver foil stamping creates high-margin luxury wedding invitations, rigid box wraps, and executive business cards without brass dies.",
      },
    ],
    howToSteps: [
      {
        name: "Match roller width to sheet format",
        text: "Select 350–390 mm for SRA3/13x19 inch digital sheets, 520 mm for B2 offset sheets, or 1600 mm for wide-format signage.",
      },
      {
        name: "Dial roller temperature to film and ink type",
        text: "Use 105–120°C for standard digital BOPP film; allow silicone rollers to stabilize before feeding production sheets.",
      },
      {
        name: "Engage the anti-curl bar for single-sided runs",
        text: "Adjust tension on single-sided covers so sheets stack flat prior to guillotining or creasing.",
      },
    ],
    faqs: [
      {
        q: "Why does thermal lamination silver or bubble on digital toner prints?",
        a: "Digital fuser oil can repel standard offset film. Use digital-grade super-stick BOPP thermal film and increase roller pressure slightly at 115–125°C.",
      },
      {
        q: "What is an AutoSnap thermal laminator?",
        a: "An AutoSnap laminator automatically overlaps, laminates, and bursts (separates) each sheet cleanly on exit without manual scissors or trimming.",
      },
      {
        q: "When should I choose a cold roll laminator instead of a thermal laminator?",
        a: "Choose a cold (or warm-assist) roll laminator for wide-format solvent/UV vinyl, heat-sensitive photo paper, and rigid board mounting up to 63 inches wide.",
      },
      {
        q: "Can I laminate textured watercolor or cotton wedding stationery?",
        a: "Lightly textured paper can be laminated with high-bond digital adhesive film and slower speed, though heavy cotton/letterpress stocks are usually finished with foil stamping or blind debossing instead of film.",
      },
    ],
    relatedProcesses: ["laminating", "foil-stamping", "creasing"],
  },
  {
    slug: "digital-foil-stamping-and-specialty-finishing",
    title: "Digital Foil Stamping, Visiting Card Slitting & Specialty Studio Finishing",
    metaTitle: "Digital Foil & Specialty Paper Finishing Guide | Okoboji",
    metaDescription:
      "Add metallic gold/silver foil without dies, automate 10-up visiting card slitting, and expand into rigid box making, ID cards, and sublimation presses.",
    keywords: [
      "digital foil printer",
      "hot foil stamping",
      "visiting card cutter",
      "rigid box machine",
      "specialty paper finishing",
    ],
    category: "Specialty Finishing",
    author: OKOBOJI_BRAND.authorName,
    authorRole: OKOBOJI_BRAND.authorRole,
    datePublished: "2026-03-01",
    dateModified: "2026-12-10",
    readTimeMinutes: 5,
    directAnswer:
      "Digital foil printers apply metallic gold, silver, and hologram foil directly to flat covers, ribbons, and wedding stationery without metal dies—ideal for 1 to 500 personalized pieces. Traditional hot-foil presses and visiting card slitters excel on repeat high-volume commercial runs.",
    summaryPoints: [
      "Digital flatbed foil printers print variable names and logos straight from CorelDRAW/PDF onto hardcovers, diaries, and wedding cards.",
      "Automatic visiting card cutters slit and cross-cut 10-up A4/SRA3 sheets into razor-sharp business cards in seconds.",
      "Corner rounders, eyelet machines, PVC ID card cutters, and rigid box groovers unlock profitable short-run studio jobs.",
    ],
    comparisonTable: {
      caption: "Specialty Finishing Equipment by Studio Application",
      headers: ["Equipment", "Setup Requirement", "Best Short-Run Jobs", "Key Benefit"],
      rows: [
        ["Digital Foil Printer", "No die — direct USB/PDF", "Personalized diaries, certificates, invites", "Zero die cost, variable data foil"],
        ["Hot Foil Stamping Press", "Brass / magnesium die", "Deep impression cotton cards, leather", "Tactile deboss + crisp metallic"],
        ["Visiting Card Cutter", "Preset slitter cassette", "Business cards, hang tags, loyalty cards", "100+ cards/minute, zero manual trim"],
        ["Rigid Box / Gluing", "Adjustable guide rails", "Luxury gift boxes, sweet & jewelry boxes", "Clean wrapped corners & V-grooves"],
      ],
    },
    sections: [
      {
        heading: "Zero-Die Metallic Foiling for Wedding & Corporate Stationery",
        body: "Traditional hot-stamping requires waiting for brass or magnesium dies. Digital thermal foil printers transfer metallic ribbon directly onto smooth coated cardstock, PU leather diaries, satin ribbons, and laminated covers in minutes—making single-copy proofs and personalized guest names profitable.",
      },
      {
        heading: "Automating Business Card & Tag Production",
        body: "Cutting 10-up visiting cards on a manual trimmer wastes operator time and risks uneven bleed margins. Dedicated electric visiting card cutters register the sheet edge and deliver clean, uniform 90 × 54 mm (or custom) cards ready for boxing.",
      },
    ],
    howToSteps: [
      {
        name: "Choose smooth stock or soft-touch lamination for digital foil",
        text: "Digital foil bonds sharpest on smooth coated cardstock, laminated covers, and flat leatherette.",
      },
      {
        name: "Standardize visiting card imposition templates",
        text: "Set your print imposition to match the slitter's fixed margin and gutter measurements.",
      },
      {
        name: "Add corner rounding or eyelet finishing",
        text: "Pair slit cards and tags with a heavy-duty corner rounder or eyelet press to command higher per-unit margins.",
      },
    ],
    faqs: [
      {
        q: "Does a digital foil printer require metal dies?",
        a: "No—digital foil printers use a thermal printhead directly controlled from your design software, eliminating die-making cost and turnaround time.",
      },
      {
        q: "What cardstock thickness can a visiting card cutter handle?",
        a: "Most commercial Okoboji visiting card cutters cleanly slit 200 to 350 GSM coated and matte laminated business card sheets.",
      },
      {
        q: "Can I foil stamp textured letterpress or watercolor paper?",
        a: "Deeply textured cotton and watercolor stocks work best with a traditional hot-foil stamping press using a metal die and higher downward pressure.",
      },
      {
        q: "Does Okoboji supply spare foil rolls, dies, and blades?",
        a: "Yes—reach out via the Quote or Support page for compatible consumables, spare slitter cassettes, and machine demonstrations.",
      },
    ],
    relatedProcesses: ["foil-stamping", "cutting", "id-card", "finishing"],
  },
];

export interface PolicyDocument {
  slug: "shipping" | "returns" | "privacy" | "terms";
  title: string;
  metaTitle: string;
  metaDescription: string;
  lastUpdated: string;
  directAnswer: string;
  sections: Array<{ heading: string; body: string }>;
}

export const POLICY_PAGES: PolicyDocument[] = [
  {
    slug: "shipping",
    title: "Shipping, Freight & Machinery Delivery Policy",
    metaTitle: "Shipping & Machinery Freight Policy | Okoboji",
    metaDescription:
      "Commercial freight dispatch, crated handling, transit insurance options, and showroom pickup terms for Okoboji Paper Studio finishing machinery.",
    lastUpdated: "2026-12-10",
    directAnswer:
      "Okoboji Paper Studio dispatches commercial print-finishing machinery across India via crated surface freight with optional transit insurance and pre-dispatch live WhatsApp video inspection.",
    sections: [
      {
        heading: "Pre-Dispatch Inspection & Live Video Verification",
        body: "Before crating, Okoboji technicians test power, clamping, blade/roller alignment, and safety sensors. Buyers may request a live WhatsApp video demonstration on +91 76765 27700 prior to shipment.",
      },
      {
        heading: "Freight, Crating & Lead Times",
        body: "In-stock benchtop machines typically dispatch within 2–4 business days; heavy hydraulic paper cutters and floor-standing perfect binders require wooden pallet/crate packing and scheduled commercial transport. Exact freight charges and GST are confirmed on your formal proforma invoice.",
      },
      {
        heading: "Transit Insurance & Delivery Readiness",
        body: "Optional transit insurance is available during formal quotation. Please verify doorway clearance, floor load capacity, and electrical phase (single-phase 220V vs. three-phase) using the machine's published footprint and power specs before delivery.",
      },
    ],
  },
  {
    slug: "returns",
    title: "Returns, Inspection & Service Policy",
    metaTitle: "Returns, Warranty & Parts Support | Okoboji",
    metaDescription:
      "Read Okoboji Paper Studio's 7-day transit-damage inspection window, warranty assistance, spare blades, and technical support policy.",
    lastUpdated: "2026-12-10",
    directAnswer:
      "Report any transit damage or dead-on-arrival issue within 7 calendar days of delivery with unboxing photos/video for rapid replacement parts, technician support, or authorized return resolution.",
    sections: [
      {
        heading: "7-Day Arrival Inspection Window",
        body: "Inspect crated machinery immediately upon delivery and record any visible packaging damage on the carrier's delivery receipt. Contact our WhatsApp support desk (+91 76765 27700) within 7 days if any mechanical or electrical defect is found.",
      },
      {
        heading: "Spare Parts, Blades & Ongoing Technical Service",
        body: "Okoboji supports commercial print shops with replacement guillotine blades, polyurethane cutting sticks, creasing matrices, rollers, dies, and remote/showroom operator guidance.",
      },
      {
        heading: "Custom-Sourced & Special-Order Machinery",
        body: "Machines sourced on special order or configured to custom electrical specifications are governed by the signed formal quotation terms.",
      },
    ],
  },
  {
    slug: "privacy",
    title: "Privacy & Search Telemetry Policy",
    metaTitle: "Privacy & Telemetry Policy | Okoboji Paper Studio",
    metaDescription:
      "How Okoboji Paper Studio handles quote inquiries, saved machines, account sync, and privacy-safe anonymized on-site search logging.",
    lastUpdated: "2026-12-10",
    directAnswer:
      "We collect only the contact details you submit for quotes, sandbox orders, or account sync, and log on-site search queries strictly in anonymized aggregate form without IP addresses or personal identifiers.",
    sections: [
      {
        heading: "Information You Provide",
        body: "Quote requests and checkout forms store your name, business name, phone/email, and machine selections solely to prepare formal quotations, availability checks, and support follow-ups.",
      },
      {
        heading: "Privacy-Safe Search Analytics",
        body: "To improve catalog coverage and surface missing models, on-site search records only the normalized search phrase, timestamp, and whether results were found. No personal data, user IDs, or IP addresses are attached to search logs.",
      },
      {
        heading: "Photo Search Privacy",
        body: "Machine photos uploaded for model identification are processed strictly to match catalog equipment and are only referenced in quote requests when you explicitly check photo consent.",
      },
    ],
  },
  {
    slug: "terms",
    title: "Terms of Sale & Quotation Notice",
    metaTitle: "Terms of Sale & Quotation Notice | Okoboji",
    metaDescription:
      "Pricing in INR, GST/freight confirmation on formal invoice, machine specification accuracy, and sandbox checkout terms for Okoboji Paper Studio.",
    lastUpdated: "2026-12-10",
    directAnswer:
      "Published prices are in Indian Rupees (INR) from verified catalog records; applicable GST, crated freight, and installation terms are finalized on the formal Okoboji proforma invoice. Online checkout operates in sandbox confirmation mode.",
    sections: [
      {
        heading: "Pricing & Formal Proforma Invoices",
        body: "All prices shown on Okoboji Paper Studio are stated in INR. Applicable taxes (GST), commercial freight, transit insurance, and optional on-site commissioning are confirmed in writing on your formal quotation.",
      },
      {
        heading: "Sandbox Checkout Mode",
        body: "Direct web checkout currently generates sandbox order confirmations for testing and order reservation workflows without processing live card payments.",
      },
      {
        heading: "Specification Accuracy",
        body: "Working widths, sheet formats, power requirements, and footprints are published directly from verified Okoboji catalog records. Contact our showroom before ordering if your job requires tight tolerance verification.",
      },
    ],
  },
];

/**
 * Generate a 1–2 sentence factual GEO direct-answer snippet for any product,
 * strictly grounded in verified database fields (never fabricating specs).
 */
export function buildProductGeoSummary(product: Product): string {
  const processDef = ALL_PROCESSES.find(p => p.slug === product.primaryProcess);
  const action = resolveBuyAction(product);
  const specBits: string[] = [];
  if (product.workingWidthMm) specBits.push(`${product.workingWidthMm} mm working width`);
  if (product.driveType) specBits.push(`${product.driveType.toLowerCase()} drive`);
  if (product.maxThickness) specBits.push(`max capacity ${product.maxThickness}`);
  if (product.sheetSize) specBits.push(`${product.sheetSize} format`);
  if (product.powerSpec) specBits.push(`${product.powerSpec}`);

  const processLabel = processDef ? processDef.shortLabel.toLowerCase() : "print-finishing equipment";
  const specClause =
    specBits.length > 0 ? ` featuring ${specBits.slice(0, 3).join(", ")}` : "";
  const priceClause = action.displayPrice
    ? ` Priced at ${formatInr(action.displayPrice)} (${product.stockStatus === "in_stock" ? "verified in stock" : "availability on request"}).`
    : " Available via formal commercial quotation.";

  return `The ${product.name}${product.sku ? ` (SKU: ${product.sku})` : ""} is a commercial ${product.brand} machine in the ${product.categoryPath} range${specClause}, built for print shops and paper studios needing reliable ${processLabel}.${priceClause}`;
}

/**
 * Generate a 1–2 sentence GEO direct-answer snippet for a process category.
 */
export function buildCategoryGeoSummary(
  proc: ProcessDefinition,
  count: number,
  priceRange?: { min: number; max: number },
  widthRange?: { min: number; max: number }
): string {
  const parts: string[] = [
    `Okoboji Paper Studio offers ${count} verified ${proc.label.toLowerCase()} machines (${proc.shortLabel.toLowerCase()}) designed for commercial print shops, copy centers, bookbinders, and stationery studios.`,
  ];
  const stats: string[] = [];
  if (widthRange && widthRange.max > 0) {
    stats.push(`working widths from ${widthRange.min} mm to ${widthRange.max} mm`);
  }
  if (priceRange && priceRange.max > 0) {
    stats.push(`pricing from ${formatInr(priceRange.min)} to ${formatInr(priceRange.max)}`);
  }
  if (stats.length > 0) {
    parts.push(`Browse models with ${stats.join(" and ")}, backed by live WhatsApp showroom demonstrations.`);
  } else {
    parts.push(proc.description);
  }
  return parts.join(" ");
}

/**
 * Build 4–6 grounded customer FAQs for a product by combining real CSV FAQs
 * with factual spec-derived Q&As (matching visible content and JSON-LD exactly).
 */
export function buildProductFaqs(product: Product): ProductFaq[] {
  const existing = Array.isArray(product.faqsJson)
    ? product.faqsJson.filter(f => f && f.q?.trim() && f.a?.trim())
    : [];

  if (existing.length >= 4) {
    return existing.slice(0, 8);
  }

  const action = resolveBuyAction(product);
  const derived: ProductFaq[] = [...existing];
  const hasQ = (needle: string) =>
    derived.some(f => f.q.toLowerCase().includes(needle.toLowerCase()));

  if (!hasQ("working width") && (product.workingWidthMm || product.sheetSize)) {
    derived.push({
      q: `What paper size or working width does the ${product.name} support?`,
      a: product.workingWidthMm
        ? `The ${product.name} provides a verified ${product.workingWidthMm} mm working width${product.sheetSize ? ` (${product.sheetSize} sheet format)` : ""}${product.maxThickness ? ` with up to ${product.maxThickness} capacity` : ""}.`
        : `The ${product.name} is specified for ${product.sheetSize} sheet formats.`,
    });
  }

  if (!hasQ("price") && !hasQ("cost")) {
    derived.push({
      q: `What is the price and availability of the ${product.name}?`,
      a: action.displayPrice
        ? `The listed price is ${formatInr(action.displayPrice)} (INR), with status "${product.stockStatus.replace("_", " ")}". Applicable GST, crated freight, and installation terms are confirmed on your formal Okoboji proforma invoice.`
        : `The ${product.name} is supplied via formal quotation—add it to your quote list or message WhatsApp ${OKOBOJI_BRAND.phoneDisplay} for current INR pricing and lead time.`,
    });
  }

  if (!hasQ("power") && (product.powerSpec || product.footprintMm || product.weightKg)) {
    const details = [
      product.powerSpec ? `Power: ${product.powerSpec}` : null,
      product.footprintMm ? `Footprint: ${product.footprintMm}` : null,
      product.weightKg ? `Weight: ${product.weightKg}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    derived.push({
      q: `What workshop space and power supply are required for the ${product.name}?`,
      a: `Verified installation specs for the ${product.name}: ${details}. Confirm door clearance and electrical outlet compatibility with our technical desk before dispatch.`,
    });
  }

  if (!hasQ("demo") && !hasQ("showroom")) {
    derived.push({
      q: `Can I see a live demonstration of the ${product.name} before purchasing?`,
      a: `Yes. Okoboji Paper Studio offers live WhatsApp video demonstrations (${OKOBOJI_BRAND.phoneDisplay}) and in-person showroom testing on real paper and cardstock stock prior to dispatch.`,
    });
  }

  if (!hasQ("parts") && !hasQ("service") && derived.length < 4) {
    derived.push({
      q: `Does Okoboji supply spare parts and technical support for the ${product.name}?`,
      a: `Yes—Okoboji provides operator guidance, replacement blades, dies, cutting sticks, and preventative maintenance support across our commercial print-finishing catalog.`,
    });
  }

  return derived.slice(0, 6);
}

/**
 * Build 4 grounded FAQs for a category collection page.
 */
export function buildCategoryFaqs(proc: ProcessDefinition, count: number): ProductFaq[] {
  return [
    {
      q: `How many ${proc.label.toLowerCase()} machines are available in the Okoboji catalog?`,
      a: `Okoboji Paper Studio currently lists ${count} verified ${proc.label.toLowerCase()} machines covering ${proc.shortLabel.toLowerCase()} for commercial print shops and studios.`,
    },
    {
      q: `How do I choose the right ${proc.label.toLowerCase()} machine for my print shop?`,
      a: `Start with your maximum untrimmed sheet width (mm), paper weight (GSM) or stack thickness, and daily job volume. Use the working-width, drive-type, and price filters on this page or compare up to 3 models side by side.`,
    },
    {
      q: `Can I schedule a live showroom demo for ${proc.label.toLowerCase()} equipment?`,
      a: `Yes—message our WhatsApp showroom desk at ${OKOBOJI_BRAND.phoneDisplay} or visit our showroom to test machines on your actual paper, cardstock, or laminated sheets.`,
    },
    {
      q: `Are prices inclusive of GST and commercial freight?`,
      a: `Listed catalog prices are in Indian Rupees (INR). Applicable GST, wooden crating, transit insurance, and pan-India freight are itemized on your formal proforma quotation.`,
    },
  ];
}

export function getGuideBySlug(slug: string): EditorialGuide | undefined {
  return EDITORIAL_GUIDES.find(g => g.slug === slug);
}

export function getPolicyBySlug(slug: string): PolicyDocument | undefined {
  return POLICY_PAGES.find(p => p.slug === slug);
}
