import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { useStore } from "@/contexts/StoreContext";
import { trpc } from "@/lib/trpc";

const DRAFT_FORM_KEY = "okoboji_quote_form_draft_v1";

export default function Quote() {
  const { user } = useAuth();
  const {
    quoteItems,
    updateQuoteQty,
    removeQuoteItem,
    addCustomModelToQuote,
    clearQuoteItems,
    pendingPhotoSummary,
  } = useStore();
  const utils = trpc.useUtils();

  const [customerName, setCustomerName] = useState(user?.name || "");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState(user?.email || "");
  const [companyName, setCompanyName] = useState("");
  const [deliveryLocation, setDeliveryLocation] = useState("");
  const [workingWidthReq, setWorkingWidthReq] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [photoConsent, setPhotoConsent] = useState(false);
  const [customModelInput, setCustomModelInput] = useState("");

  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `qt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );
  const [submittedRef, setSubmittedRef] = useState<{
    referenceNumber: string;
    status: string;
    deduplicated: boolean;
  } | null>(null);

  // Restore saved form draft so failures or page reloads never lose buyer input
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_FORM_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.customerName && !customerName) setCustomerName(parsed.customerName);
        if (parsed.customerPhone) setCustomerPhone(parsed.customerPhone);
        if (parsed.customerEmail && !customerEmail) setCustomerEmail(parsed.customerEmail);
        if (parsed.companyName) setCompanyName(parsed.companyName);
        if (parsed.deliveryLocation) setDeliveryLocation(parsed.deliveryLocation);
        if (parsed.workingWidthReq) setWorkingWidthReq(parsed.workingWidthReq);
        if (parsed.jobDescription) setJobDescription(parsed.jobDescription);
      }
    } catch {}
  }, []);

  useEffect(() => {
    localStorage.setItem(
      DRAFT_FORM_KEY,
      JSON.stringify({
        customerName,
        customerPhone,
        customerEmail,
        companyName,
        deliveryLocation,
        workingWidthReq,
        jobDescription,
      })
    );
  }, [
    customerName,
    customerPhone,
    customerEmail,
    companyName,
    deliveryLocation,
    workingWidthReq,
    jobDescription,
  ]);

  const submitMut = trpc.quotes.submit.useMutation();

  const hasCustomSourcing = quoteItems.some(i => i.productId == null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      toast.error("Please provide your name.");
      return;
    }
    if (!customerPhone.trim() && !customerEmail.trim()) {
      toast.error("Please provide at least one contact method (phone number or email).");
      return;
    }
    if (quoteItems.length === 0) {
      toast.error("Add at least one machine or custom model to your quote request.");
      return;
    }

    try {
      const res = await submitMut.mutateAsync({
        idempotencyKey,
        requestType: hasCustomSourcing ? "sourcing" : "quote",
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || undefined,
        customerEmail: customerEmail.trim() || undefined,
        companyName: companyName.trim() || undefined,
        deliveryLocation: deliveryLocation.trim() || undefined,
        workingWidthReq: workingWidthReq.trim() || undefined,
        jobDescription: jobDescription.trim() || undefined,
        photoConsentGranted: Boolean(pendingPhotoSummary && photoConsent),
        photoSummary: pendingPhotoSummary && photoConsent ? pendingPhotoSummary : undefined,
        items: quoteItems.map(i => ({
          productId: i.productId,
          productName: i.productName,
          sku: i.sku ?? null,
          quantity: i.quantity,
        })),
      });

      // Only return reference number and clear draft AFTER the server confirms persistence
      setSubmittedRef({
        referenceNumber: res.quote.referenceNumber,
        status: res.quote.status,
        deduplicated: res.deduplicated,
      });
      clearQuoteItems();
      localStorage.removeItem(DRAFT_FORM_KEY);
      utils.quotes.draft.invalidate();
      utils.quotes.mine.invalidate();
      toast.success(`Quote request saved — Reference ${res.quote.referenceNumber}`);
    } catch (err) {
      // Preserve draft automatically on failure
      toast.error(
        err instanceof Error
          ? `${err.message} Your draft has been preserved.`
          : "Submission failed. Your draft has been preserved."
      );
    }
  };

  if (submittedRef) {
    return (
      <div className="studio-shell py-10 max-w-2xl">
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-7 h-7 text-[#2F5E3F] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
                Request Saved {submittedRef.deduplicated ? "(Idempotent Replay)" : ""}
              </p>
              <h1 className="font-editorial text-3xl sm:text-4xl text-[#211E1B] mt-1">
                Quote request received
              </h1>
              <p className="text-sm text-[#62584E] mt-2">
                Your persisted reference number is{" "}
                <strong className="text-[#211E1B] tabular-nums">
                  {submittedRef.referenceNumber}
                </strong>
                . Current status: <strong>{submittedRef.status}</strong>.
              </p>
            </div>
          </div>

          <p className="text-sm text-[#62584E] leading-relaxed border-t border-[#D8CABB] pt-4">
            Our Okoboji equipment specialists will review your requested models, working width, and
            delivery location and reach out via the contact method you supplied.
          </p>

          <div className="flex flex-wrap gap-3">
            <Link href="/account" className="studio-btn-primary">
              Track status in Account
            </Link>
            <button
              type="button"
              onClick={() => {
                setSubmittedRef(null);
                setIdempotencyKey(`qt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
              }}
              className="studio-btn-outline"
            >
              Start another quote
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="studio-shell py-8 lg:py-10">
      <div className="pb-6 border-b border-[#D8CABB]">
        <div className="flex items-center gap-2.5 mb-2">
          <span className="studio-rule" />
          <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
            Separate Quote & Custom Sourcing Desk
          </span>
        </div>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#211E1B]">
          Quote & sourcing request
        </h1>
        <p className="text-sm text-[#62584E] mt-2 max-w-2xl">
          Request formal GST quotations, check on-order availability, or ask Okoboji to source a
          specific machine model not listed in our online catalog.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        {/* Left: Requested Models & Quantities */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-[#FFFCF6] border border-[#D8CABB] p-5 space-y-4">
            <h2 className="font-editorial text-2xl text-[#211E1B]">
              Models in this request ({quoteItems.length})
            </h2>

            {quoteItems.length === 0 ? (
              <p className="text-sm text-[#62584E] py-3">
                No catalog machines added yet. Add a machine from the{" "}
                <Link href="/catalog" className="underline text-[#A34F2A]">
                  catalog
                </Link>{" "}
                or enter a custom model name below.
              </p>
            ) : (
              <ul className="divide-y divide-[#D8CABB]">
                {quoteItems.map(item => (
                  <li key={item.key} className="py-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#211E1B]">{item.productName}</p>
                        <p className="text-xs text-[#62584E]">
                          {item.sku ? `SKU: ${item.sku}` : "Custom sourcing model"}
                        </p>
                        {item.notes && (
                          <p className="text-xs text-[#8C5A1E] mt-0.5">{item.notes}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeQuoteItem(item.key)}
                        aria-label={`Remove ${item.productName}`}
                        className="p-1.5 text-[#62584E] hover:text-[#9A2C22]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="inline-flex items-center border border-[#D8CABB] bg-[#F7F2E8]">
                      <button
                        type="button"
                        onClick={() => updateQuoteQty(item.key, item.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-9 text-center text-xs font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuoteQty(item.key, item.quantity + 1)}
                        aria-label="Increase quantity"
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {/* Add custom/absent model for sourcing */}
            <div className="pt-3 border-t border-[#D8CABB] space-y-2">
              <label
                htmlFor="custom-model-input"
                className="block text-xs font-semibold uppercase tracking-[0.1em] text-[#62584E]"
              >
                Add unlisted machine to source
              </label>
              <div className="flex gap-2">
                <input
                  id="custom-model-input"
                  type="text"
                  value={customModelInput}
                  onChange={e => setCustomModelInput(e.target.value)}
                  placeholder="e.g. Polar 78X or Duplo creaser"
                  className="flex-1 min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!customModelInput.trim()) return;
                    await addCustomModelToQuote({ modelName: customModelInput.trim() });
                    setCustomModelInput("");
                  }}
                  className="studio-btn-outline text-xs px-4"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Requirements & Contact Form */}
        <div className="lg:col-span-7 bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-5">
          <h2 className="font-editorial text-2xl text-[#211E1B]">
            Job requirements & contact details
          </h2>

          <p className="text-xs text-[#62584E]">
            Fields marked <span className="text-[#A34F2A]">*</span> are required (Name plus at
            least one contact method: phone or email). Your contact details are used solely to send
            your formal Okoboji quote and coordinate optional machine demonstrations.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="qt-name" className="block text-xs font-medium text-[#62584E] mb-1">
                Your Name <span className="text-[#A34F2A]">*</span>
              </label>
              <input
                id="qt-name"
                required
                type="text"
                value={customerName}
                onChange={e => setCustomerName(e.target.value)}
                className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div>
              <label htmlFor="qt-company" className="block text-xs font-medium text-[#62584E] mb-1">
                Company / Print Studio
              </label>
              <input
                id="qt-company"
                type="text"
                value={companyName}
                onChange={e => setCompanyName(e.target.value)}
                className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div>
              <label htmlFor="qt-phone" className="block text-xs font-medium text-[#62584E] mb-1">
                Phone / WhatsApp <span className="text-[#A34F2A]">* (or email)</span>
              </label>
              <input
                id="qt-phone"
                type="tel"
                value={customerPhone}
                onChange={e => setCustomerPhone(e.target.value)}
                placeholder="+91 98XXX XXXXX"
                className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div>
              <label htmlFor="qt-email" className="block text-xs font-medium text-[#62584E] mb-1">
                Email Address <span className="text-[#A34F2A]">* (or phone)</span>
              </label>
              <input
                id="qt-email"
                type="email"
                value={customerEmail}
                onChange={e => setCustomerEmail(e.target.value)}
                placeholder="name@company.in"
                className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div>
              <label htmlFor="qt-location" className="block text-xs font-medium text-[#62584E] mb-1">
                Delivery City / State
              </label>
              <input
                id="qt-location"
                type="text"
                value={deliveryLocation}
                onChange={e => setDeliveryLocation(e.target.value)}
                placeholder="e.g. Mumbai, Maharashtra"
                className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
            <div>
              <label htmlFor="qt-width" className="block text-xs font-medium text-[#62584E] mb-1">
                Required Working Width / Sheet Size
              </label>
              <input
                id="qt-width"
                type="text"
                value={workingWidthReq}
                onChange={e => setWorkingWidthReq(e.target.value)}
                placeholder="e.g. A3+, 520mm, 1600mm"
                className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="qt-job" className="block text-xs font-medium text-[#62584E] mb-1">
              Job Description & Material Thickness (GSM / volume)
            </label>
            <textarea
              id="qt-job"
              rows={3}
              value={jobDescription}
              onChange={e => setJobDescription(e.target.value)}
              placeholder="Tell us the stock weight (e.g. 300gsm art card), daily output volume, or specific model plate notes..."
              className="w-full p-3 bg-[#F7F2E8] border border-[#D8CABB]"
            />
          </div>

          {/* Explicit Opt-in Consent before including Photo Match Summary */}
          {pendingPhotoSummary && (
            <div className="p-4 border border-[#A34F2A]/50 bg-[#F7F2E8] space-y-2">
              <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={photoConsent}
                  onChange={e => setPhotoConsent(e.target.checked)}
                  className="accent-[#A34F2A] w-4 h-4 mt-1"
                />
                <span>
                  Include my photo-identification summary (<strong>{pendingPhotoSummary}</strong>)
                  with this sourcing request. (No raw location metadata is shared.)
                </span>
              </label>
            </div>
          )}

          {submitMut.error && (
            <div role="alert" className="p-3 bg-[#9A2C22]/5 border border-[#9A2C22]/40 text-xs text-[#9A2C22] flex gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submitMut.error.message}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <span className="text-[0.72rem] text-[#62584E] tabular-nums">
              Request key: {idempotencyKey}
            </span>
            <button
              type="submit"
              disabled={submitMut.isPending}
              className="studio-btn-primary"
            >
              {submitMut.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving request…</span>
                </>
              ) : (
                <span>Submit quote request</span>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
