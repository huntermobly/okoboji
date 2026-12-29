export interface StoreGeneralSettings {
  storeName: string;
  tagline: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLink: string;
  currency: "INR";
  supportEmail: string;
  businessHours: string;
}

export interface StoreContactSettings {
  whatsappNumber: string;
  whatsappDisplay: string;
  defaultWhatsappMessage: string;
  liveDemoWhatsapp: string;
  liveDemoLabel: string;
  showroomLabel: string;
  showroomAddress: string;
  showroomMapUrl: string;
}

export interface StoreCommerceSettings {
  checkoutMode: "sandbox" | "quote_only";
  applyGstAtCheckout: boolean;
  gstPercent: number;
  freeShippingThresholdInr: number;
  handlingDaysMin: number;
  handlingDaysMax: number;
  transitDaysMin: number;
  transitDaysMax: number;
  returnWindowDays: number;
  allowGuestCheckout: boolean;
  allowCoupons: boolean;
}

export interface StoreInventorySettings {
  globalLowStockThreshold: number;
  defaultReorderPoint: number;
  autoMarkOutOfStockAtZero: boolean;
  autoDeductStockOnOrder: boolean;
  autoRestoreStockOnCancel: boolean;
  enableLowStockAlerts: boolean;
}

export interface StoreSeoSettings {
  siteUrlOverride: string;
  titleSuffix: string;
  defaultMetaDescription: string;
  indexNowEnabled: boolean;
  autoPingIndexNowOnSave: boolean;
  enableLlmsTxt: boolean;
  enableProductMarkdownMirror: boolean;
  enableMerchantFeed: boolean;
  googleAnalyticsId: string;
  searchConsoleVerification: string;
}

export interface StoreFeatureFlags {
  enablePhotoSearch: boolean;
  enableCompare: boolean;
  enableOfferBlocks: boolean;
  enableDirectCartCheckout: boolean;
  enableQuoteWorkflow: boolean;
}

export interface StoreSettingsConfig {
  general: StoreGeneralSettings;
  contact: StoreContactSettings;
  commerce: StoreCommerceSettings;
  inventory: StoreInventorySettings;
  seo: StoreSeoSettings;
  features: StoreFeatureFlags;
}

export const DEFAULT_STORE_SETTINGS: StoreSettingsConfig = {
  general: {
    storeName: "Okoboji Paper Studio",
    tagline: "Commercial Print-Finishing Machinery · Engineered for Indian Pressrooms",
    announcementEnabled: false,
    announcementText: "Live video demonstrations available from our Bangalore showroom · Call or WhatsApp for bulk pressroom setups.",
    announcementLink: "/support",
    currency: "INR",
    supportEmail: "sales@okoboji.in",
    businessHours: "Mon–Sat, 10:00 AM – 6:30 PM IST",
  },
  contact: {
    whatsappNumber: "7676527700",
    whatsappDisplay: "+91 76765 27700",
    defaultWhatsappMessage: "Hello Okoboji, I would like information about {product_name} ({product_url}).",
    liveDemoWhatsapp: "7676527700",
    liveDemoLabel: "Schedule live demo",
    showroomLabel: "Bangalore Showroom",
    showroomAddress: "Bangalore, Karnataka, India",
    showroomMapUrl: "https://maps.app.goo.gl/558L82vZ1W4t9k6s9",
  },
  commerce: {
    checkoutMode: "sandbox",
    applyGstAtCheckout: false,
    gstPercent: 18,
    freeShippingThresholdInr: 0,
    handlingDaysMin: 1,
    handlingDaysMax: 3,
    transitDaysMin: 3,
    transitDaysMax: 7,
    returnWindowDays: 7,
    allowGuestCheckout: true,
    allowCoupons: true,
  },
  inventory: {
    globalLowStockThreshold: 2,
    defaultReorderPoint: 3,
    autoMarkOutOfStockAtZero: true,
    autoDeductStockOnOrder: true,
    autoRestoreStockOnCancel: true,
    enableLowStockAlerts: true,
  },
  seo: {
    siteUrlOverride: "",
    titleSuffix: "Okoboji",
    defaultMetaDescription:
      "Commercial paper cutting, perfect binding, creasing, and laminating machines in India with transparent INR pricing and verified specifications.",
    indexNowEnabled: true,
    autoPingIndexNowOnSave: true,
    enableLlmsTxt: true,
    enableProductMarkdownMirror: true,
    enableMerchantFeed: true,
    googleAnalyticsId: "",
    searchConsoleVerification: "",
  },
  features: {
    enablePhotoSearch: true,
    enableCompare: true,
    enableOfferBlocks: true,
    enableDirectCartCheckout: true,
    enableQuoteWorkflow: true,
  },
};

export type PublicStoreSettings = {
  general: StoreGeneralSettings;
  contact: StoreContactSettings;
  commerce: Pick<
    StoreCommerceSettings,
    | "checkoutMode"
    | "applyGstAtCheckout"
    | "gstPercent"
    | "freeShippingThresholdInr"
    | "handlingDaysMin"
    | "handlingDaysMax"
    | "transitDaysMin"
    | "transitDaysMax"
    | "returnWindowDays"
    | "allowGuestCheckout"
    | "allowCoupons"
  >;
  features: StoreFeatureFlags;
  seo: Pick<
    StoreSeoSettings,
    "titleSuffix" | "defaultMetaDescription" | "enableProductMarkdownMirror" | "enableLlmsTxt" | "enableMerchantFeed"
  >;
};

export function toPublicStoreSettings(cfg: StoreSettingsConfig): PublicStoreSettings {
  return {
    general: cfg.general,
    contact: cfg.contact,
    commerce: {
      checkoutMode: cfg.commerce.checkoutMode,
      applyGstAtCheckout: cfg.commerce.applyGstAtCheckout,
      gstPercent: cfg.commerce.gstPercent,
      freeShippingThresholdInr: cfg.commerce.freeShippingThresholdInr,
      handlingDaysMin: cfg.commerce.handlingDaysMin,
      handlingDaysMax: cfg.commerce.handlingDaysMax,
      transitDaysMin: cfg.commerce.transitDaysMin,
      transitDaysMax: cfg.commerce.transitDaysMax,
      returnWindowDays: cfg.commerce.returnWindowDays,
      allowGuestCheckout: cfg.commerce.allowGuestCheckout,
      allowCoupons: cfg.commerce.allowCoupons,
    },
    features: cfg.features,
    seo: {
      titleSuffix: cfg.seo.titleSuffix,
      defaultMetaDescription: cfg.seo.defaultMetaDescription,
      enableProductMarkdownMirror: cfg.seo.enableProductMarkdownMirror,
      enableLlmsTxt: cfg.seo.enableLlmsTxt,
      enableMerchantFeed: cfg.seo.enableMerchantFeed,
    },
  };
}
