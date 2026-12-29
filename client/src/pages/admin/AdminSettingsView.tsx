import React, { useEffect, useState } from "react";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { DEFAULT_STORE_SETTINGS, type StoreSettingsConfig } from "../../../../shared/settings";

type SettingsTab = keyof StoreSettingsConfig;

const SETTINGS_TABS: Array<{ key: SettingsTab; label: string; desc: string }> = [
  { key: "general", label: "General & Banner", desc: "Store name, hours, and live header announcement" },
  { key: "contact", label: "WhatsApp & Showroom", desc: "Sales desk numbers, live demo CTA, and map URL" },
  { key: "commerce", label: "Commerce & GST", desc: "Checkout mode, GST rate, shipping lead times, returns" },
  { key: "inventory", label: "Inventory Rules", desc: "Thresholds, automatic deduction & cancel restocking" },
  { key: "seo", label: "SEO & AI Search", desc: "Canonical override, IndexNow, llms.txt & feeds" },
  { key: "features", label: "Feature Flags", desc: "Toggle storefront modules cleanly without redeploys" },
];

export function AdminSettingsView() {
  const utils = trpc.useUtils();
  const query = trpc.admin.settings.get.useQuery();

  const [tab, setTab] = useState<SettingsTab>("general");
  const [draft, setDraft] = useState<StoreSettingsConfig>(DEFAULT_STORE_SETTINGS);

  useEffect(() => {
    if (query.data) setDraft(query.data);
  }, [query.data]);

  const updateGeneral = trpc.admin.settings.updateGeneral.useMutation();
  const updateContact = trpc.admin.settings.updateContact.useMutation();
  const updateCommerce = trpc.admin.settings.updateCommerce.useMutation();
  const updateInventory = trpc.admin.settings.updateInventory.useMutation();
  const updateSeo = trpc.admin.settings.updateSeo.useMutation();
  const updateFeatures = trpc.admin.settings.updateFeatures.useMutation();
  const resetMut = trpc.admin.settings.reset.useMutation();

  const saving =
    updateGeneral.isPending ||
    updateContact.isPending ||
    updateCommerce.isPending ||
    updateInventory.isPending ||
    updateSeo.isPending ||
    updateFeatures.isPending;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let next: StoreSettingsConfig;
      if (tab === "general") next = await updateGeneral.mutateAsync(draft.general);
      else if (tab === "contact") next = await updateContact.mutateAsync(draft.contact);
      else if (tab === "commerce") next = await updateCommerce.mutateAsync(draft.commerce);
      else if (tab === "inventory") next = await updateInventory.mutateAsync(draft.inventory);
      else if (tab === "seo") next = await updateSeo.mutateAsync(draft.seo);
      else next = await updateFeatures.mutateAsync(draft.features);

      setDraft(next);
      utils.admin.settings.get.invalidate();
      utils.settings.public.invalidate();
      toast.success(`Saved ${tab} settings — live across storefront & backend`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    }
  };

  const handleReset = async () => {
    if (!window.confirm(`Reset "${tab}" settings back to verified Okoboji defaults?`)) return;
    try {
      const next = await resetMut.mutateAsync({ section: tab });
      setDraft(next);
      utils.admin.settings.get.invalidate();
      utils.settings.public.invalidate();
      toast.success(`Reset ${tab} settings to defaults`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Settings Navigation */}
      <aside className="lg:col-span-3 space-y-1.5">
        {SETTINGS_TABS.map(item => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`w-full text-left p-3.5 border transition-colors ${
              tab === item.key
                ? "bg-[#211E1B] text-[#F7F2E8] border-[#211E1B]"
                : "bg-[#FFFCF6] text-[#211E1B] border-[#D8CABB] hover:border-[#A34F2A]"
            }`}
          >
            <p className="text-xs font-semibold uppercase tracking-[0.08em]">{item.label}</p>
            <p
              className={`text-[0.72rem] mt-0.5 ${
                tab === item.key ? "text-[#D8CABB]" : "text-[#62584E]"
              }`}
            >
              {item.desc}
            </p>
          </button>
        ))}
      </aside>

      {/* Right Settings Form */}
      <form
        onSubmit={handleSave}
        className="lg:col-span-9 bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-5 text-xs"
      >
        <div className="border-b border-[#D8CABB] pb-3 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl text-[#211E1B]">
              {SETTINGS_TABS.find(t => t.key === tab)?.label}
            </h2>
            <p className="text-[#62584E]">
              {SETTINGS_TABS.find(t => t.key === tab)?.desc}
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            disabled={resetMut.isPending}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D8CABB] hover:border-[#211E1B] text-[#62584E]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Section</span>
          </button>
        </div>

        {tab === "general" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#62584E] mb-1">Store Brand Name</label>
              <input
                value={draft.general.storeName}
                onChange={e =>
                  setDraft(p => ({ ...p, general: { ...p.general, storeName: e.target.value } }))
                }
                className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#62584E] mb-1">Support Email</label>
              <input
                value={draft.general.supportEmail}
                onChange={e =>
                  setDraft(p => ({ ...p, general: { ...p.general, supportEmail: e.target.value } }))
                }
                className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#62584E] mb-1">Store Tagline</label>
              <input
                value={draft.general.tagline}
                onChange={e =>
                  setDraft(p => ({ ...p, general: { ...p.general, tagline: e.target.value } }))
                }
                className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#62584E] mb-1">Showroom Business Hours</label>
              <input
                value={draft.general.businessHours}
                onChange={e =>
                  setDraft(p => ({
                    ...p,
                    general: { ...p.general, businessHours: e.target.value },
                  }))
                }
                className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div className="sm:col-span-2 p-4 bg-[#F7F2E8] border border-[#D8CABB] space-y-3">
              <label className="inline-flex items-center gap-2 font-semibold text-[#211E1B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.general.announcementEnabled}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      general: { ...p.general, announcementEnabled: e.target.checked },
                    }))
                  }
                  className="accent-[#A34F2A]"
                />
                <span>Enable Storefront Top Announcement Bar</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  value={draft.general.announcementText}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      general: { ...p.general, announcementText: e.target.value },
                    }))
                  }
                  placeholder="Announcement message"
                  className="sm:col-span-2 min-h-[38px] px-3 bg-[#FFFCF6] border border-[#D8CABB]"
                />
                <input
                  value={draft.general.announcementLink}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      general: { ...p.general, announcementLink: e.target.value },
                    }))
                  }
                  placeholder="/support"
                  className="min-h-[38px] px-3 bg-[#FFFCF6] border border-[#D8CABB]"
                />
              </div>
            </div>
          </div>
        )}

        {tab === "contact" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#62584E] mb-1">Sales WhatsApp (digits)</label>
              <input
                value={draft.contact.whatsappNumber}
                onChange={e =>
                  setDraft(p => ({
                    ...p,
                    contact: { ...p.contact, whatsappNumber: e.target.value },
                  }))
                }
                className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#62584E] mb-1">Display Phone Label</label>
              <input
                value={draft.contact.whatsappDisplay}
                onChange={e =>
                  setDraft(p => ({
                    ...p,
                    contact: { ...p.contact, whatsappDisplay: e.target.value },
                  }))
                }
                className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#62584E] mb-1">Live Demo WhatsApp</label>
              <input
                value={draft.contact.liveDemoWhatsapp}
                onChange={e =>
                  setDraft(p => ({
                    ...p,
                    contact: { ...p.contact, liveDemoWhatsapp: e.target.value },
                  }))
                }
                className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#62584E] mb-1">Showroom Button Label</label>
              <input
                value={draft.contact.showroomLabel}
                onChange={e =>
                  setDraft(p => ({
                    ...p,
                    contact: { ...p.contact, showroomLabel: e.target.value },
                  }))
                }
                className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#62584E] mb-1">Showroom Google Maps URL</label>
              <input
                value={draft.contact.showroomMapUrl}
                onChange={e =>
                  setDraft(p => ({
                    ...p,
                    contact: { ...p.contact, showroomMapUrl: e.target.value },
                  }))
                }
                className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#62584E] mb-1">Showroom Address</label>
              <input
                value={draft.contact.showroomAddress}
                onChange={e =>
                  setDraft(p => ({
                    ...p,
                    contact: { ...p.contact, showroomAddress: e.target.value },
                  }))
                }
                className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
          </div>
        )}

        {tab === "commerce" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-medium text-[#62584E] mb-1">Checkout Mode</label>
                <select
                  value={draft.commerce.checkoutMode}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      commerce: {
                        ...p.commerce,
                        checkoutMode: e.target.value as "sandbox" | "quote_only",
                      },
                    }))
                  }
                  className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                >
                  <option value="sandbox">Direct Sandbox Checkout + Quotes</option>
                  <option value="quote_only">B2B Quote-Only Mode</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#62584E] mb-1">GST Rate (%)</label>
                <input
                  type="number"
                  min={0}
                  max={28}
                  value={draft.commerce.gstPercent}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      commerce: { ...p.commerce, gstPercent: Number(e.target.value) || 0 },
                    }))
                  }
                  className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-[#62584E] mb-1">Return Window (Days)</label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={draft.commerce.returnWindowDays}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      commerce: { ...p.commerce, returnWindowDays: Number(e.target.value) || 0 },
                    }))
                  }
                  className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[#62584E] mb-1">Handling Min (Days)</label>
                <input
                  type="number"
                  value={draft.commerce.handlingDaysMin}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      commerce: { ...p.commerce, handlingDaysMin: Number(e.target.value) || 0 },
                    }))
                  }
                  className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[#62584E] mb-1">Handling Max (Days)</label>
                <input
                  type="number"
                  value={draft.commerce.handlingDaysMax}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      commerce: { ...p.commerce, handlingDaysMax: Number(e.target.value) || 0 },
                    }))
                  }
                  className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[#62584E] mb-1">Transit Min (Days)</label>
                <input
                  type="number"
                  value={draft.commerce.transitDaysMin}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      commerce: { ...p.commerce, transitDaysMin: Number(e.target.value) || 1 },
                    }))
                  }
                  className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[#62584E] mb-1">Transit Max (Days)</label>
                <input
                  type="number"
                  value={draft.commerce.transitDaysMax}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      commerce: { ...p.commerce, transitDaysMax: Number(e.target.value) || 1 },
                    }))
                  }
                  className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              {(
                [
                  {
                    key: "applyGstAtCheckout",
                    label: "Apply GST automatically to storefront checkout totals",
                  },
                  { key: "allowCoupons", label: "Allow promotional & B2B coupon codes at checkout" },
                  { key: "allowGuestCheckout", label: "Allow guest buyers to complete checkout" },
                ] as const
              ).map(flag => (
                <label key={flag.key} className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.commerce[flag.key]}
                    onChange={e =>
                      setDraft(p => ({
                        ...p,
                        commerce: { ...p.commerce, [flag.key]: e.target.checked },
                      }))
                    }
                    className="accent-[#A34F2A]"
                  />
                  <span>{flag.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {tab === "inventory" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-[#62584E] mb-1">
                  Global Low-Stock Alert Threshold
                </label>
                <input
                  type="number"
                  min={1}
                  value={draft.inventory.globalLowStockThreshold}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      inventory: {
                        ...p.inventory,
                        globalLowStockThreshold: Number(e.target.value) || 1,
                      },
                    }))
                  }
                  className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-[#62584E] mb-1">
                  Default Reorder Point
                </label>
                <input
                  type="number"
                  min={1}
                  value={draft.inventory.defaultReorderPoint}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      inventory: {
                        ...p.inventory,
                        defaultReorderPoint: Number(e.target.value) || 1,
                      },
                    }))
                  }
                  className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
                />
              </div>
            </div>
            <div className="space-y-2.5 pt-2">
              {(
                [
                  {
                    key: "autoDeductStockOnOrder",
                    label: "Automatically deduct stock & log ledger entry on confirmed orders",
                  },
                  {
                    key: "autoRestoreStockOnCancel",
                    label: "Automatically restore stock when an admin cancels a confirmed order",
                  },
                  {
                    key: "autoMarkOutOfStockAtZero",
                    label: "Auto-mark SKU as backorder/unavailable when quantity drops to 0",
                  },
                  {
                    key: "enableLowStockAlerts",
                    label: "Generate real-time low-stock and out-of-stock alerts",
                  },
                ] as const
              ).map(flag => (
                <label key={flag.key} className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.inventory[flag.key]}
                    onChange={e =>
                      setDraft(p => ({
                        ...p,
                        inventory: { ...p.inventory, [flag.key]: e.target.checked },
                      }))
                    }
                    className="accent-[#A34F2A]"
                  />
                  <span>{flag.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {tab === "seo" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-[#62584E] mb-1">
                  Canonical Production URL Override (optional)
                </label>
                <input
                  value={draft.seo.siteUrlOverride}
                  onChange={e =>
                    setDraft(p => ({ ...p, seo: { ...p.seo, siteUrlOverride: e.target.value } }))
                  }
                  placeholder="https://okoboji.in"
                  className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#62584E] mb-1">
                  Google Search Console Verification Code
                </label>
                <input
                  value={draft.seo.searchConsoleVerification}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      seo: { ...p.seo, searchConsoleVerification: e.target.value },
                    }))
                  }
                  placeholder="google-site-verification content token"
                  className="w-full min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                />
              </div>
            </div>
            <div className="space-y-2.5 pt-2">
              {(
                [
                  {
                    key: "autoPingIndexNowOnSave",
                    label: "Automatically ping IndexNow whenever a published machine is created or edited",
                  },
                  { key: "enableLlmsTxt", label: "Publish /llms.txt AI search manifest" },
                  {
                    key: "enableProductMarkdownMirror",
                    label: "Publish clean /product/:slug.md Markdown mirrors for AI engines",
                  },
                  {
                    key: "enableMerchantFeed",
                    label: "Serve live Google & Bing Merchant shopping feeds",
                  },
                ] as const
              ).map(flag => (
                <label key={flag.key} className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.seo[flag.key]}
                    onChange={e =>
                      setDraft(p => ({
                        ...p,
                        seo: { ...p.seo, [flag.key]: e.target.checked },
                      }))
                    }
                    className="accent-[#A34F2A]"
                  />
                  <span>{flag.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {tab === "features" && (
          <div className="space-y-3">
            {(
              [
                {
                  key: "enablePhotoSearch",
                  label: "Photo-based Machine Identification (Search by Photo)",
                },
                {
                  key: "enableCompare",
                  label: "Side-by-Side Specification Comparison Bar (up to 3 machines)",
                },
                {
                  key: "enableOfferBlocks",
                  label: "Enriched CSV Offer Blocks (Live Demo, Insurance, Finance, Service)",
                },
                {
                  key: "enableDirectCartCheckout",
                  label: "Direct Storefront Cart & Sandbox Checkout",
                },
                {
                  key: "enableQuoteWorkflow",
                  label: "B2B Quote List & Custom Machinery Sourcing Workflow",
                },
              ] as const
            ).map(flag => (
              <label
                key={flag.key}
                className="flex items-center justify-between p-3.5 bg-[#F7F2E8] border border-[#D8CABB] cursor-pointer"
              >
                <span className="font-medium text-[#211E1B]">{flag.label}</span>
                <input
                  type="checkbox"
                  checked={draft.features[flag.key]}
                  onChange={e =>
                    setDraft(p => ({
                      ...p,
                      features: { ...p.features, [flag.key]: e.target.checked },
                    }))
                  }
                  className="accent-[#A34F2A] w-4 h-4"
                />
              </label>
            ))}
          </div>
        )}

        <div className="pt-4 border-t border-[#D8CABB] flex justify-end">
          <button type="submit" disabled={saving} className="studio-btn-primary text-xs">
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving…</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save Settings</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
