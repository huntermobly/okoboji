/**
 * Okoboji Paper Studio — Platform-Neutral Design Tokens
 * Shared source of truth for Web (CSS/Tailwind) and future iOS/Android native clients.
 */
export const paperStudioTokens = {
  brand: {
    name: "OKOBOJI",
    subtitle: "Paper Studio",
    wordmarkTracking: "0.26em",
  },
  color: {
    paper: "#F7F2E8",
    porcelain: "#FFFCF6",
    ink: "#211E1B",
    umber: "#62584E",
    terracotta: "#A34F2A",
    linen: "#D8CABB",
    sand: "#EFE7D8",
    stone: "#EAE1D1",
    success: "#2F5E3F",
    warning: "#8C5A1E",
    danger: "#9A2C22",
  },
  typography: {
    displayFont: "'Bodoni Moda', Georgia, 'Times New Roman', serif",
    bodyFont: "'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    nativeEquivalents: {
      ios: { display: "BodoniModa-Regular", body: "Manrope-Regular" },
      android: { display: "bodoni_moda_regular", body: "manrope_regular" },
    },
    scale: {
      heroDesktopPx: { min: 88, max: 108, lineHeight: 0.96 },
      heroMobilePx: { min: 44, max: 54, lineHeight: 1.0 },
      categoryTitlePx: { min: 28, max: 36, lineHeight: 1.15 },
      bodyPx: { min: 16, max: 18, lineHeight: 1.55 },
      inputMinPx: 16,
    },
    tabularNumerals: true,
  },
  spacing: {
    unitPx: 8,
    desktopGutterPx: { min: 48, max: 64 },
    mobileGutterPx: { min: 16, max: 20 },
    maxContentWidthPx: 1536,
    minTouchTargetPx: 44,
  },
  radii: {
    buttonPx: 2,
    cardPx: 2,
    inputPx: 2,
    pillPx: 9999,
  },
  borders: {
    hairlineWidthPx: 1,
    hairlineColor: "#D8CABB",
    inkOutlineColor: "#211E1B",
    accentRuleWidthPx: 28,
    accentRuleHeightPx: 2,
  },
  motion: {
    fadeFastMs: 160,
    fadeStandardMs: 240,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    heroStill: true,
    respectReducedMotion: true,
  },
  breakpoints: {
    phoneMaxPx: 639,
    tabletMinPx: 640,
    tabletMaxPx: 1023,
    desktopMinPx: 1024,
    desktopMaxPx: 1599,
    wideMinPx: 1600,
  },
} as const;

export type PaperStudioTokens = typeof paperStudioTokens;
