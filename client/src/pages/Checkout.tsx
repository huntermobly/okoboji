import React, { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { useStore } from "@/contexts/StoreContext";
import { trpc } from "@/lib/trpc";
import { formatInr, resolveBuyAction } from "../../../shared/catalog";

type SandboxOutcome =
  | "sandbox_confirmed"
  | "sandbox_pending"
  | "sandbox_cancelled"
  | "sandbox_failed";

export default function Checkout() {
  const { user } = useAuth();
  const { cartItems, clearCart } = useStore();
  const utils = trpc.useUtils();

  const [customerName, setCustomerName] = useState(user?.name || "");
  const [customerEmail, setCustomerEmail] = useState(user?.email || "");
  const [customerPhone, setCustomerPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [deliveryCity, setDeliveryCity] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [outcome, setOutcome] = useState<SandboxOutcome>("sandbox_confirmed");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountInr: number;
    message: string;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  const settingsQuery = trpc.settings.public.useQuery();
  const commerceCfg = settingsQuery.data?.commerce;

  // Stable idempotency key per checkout attempt so retries never create duplicate orders
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  const [completedReceipt, setCompletedReceipt] = useState<{
    orderNumber: string;
    orderStatus: string;
    paymentStatus: string;
    totalInr: number;
    deduplicated: boolean;
    items: Array<{ productName: string; quantity: number; lineTotalInr: number }>;
  } | null>(null);

  const createOrderMut = trpc.orders.createSandbox.useMutation();

  const subtotalInr = useMemo(
    () =>
      cartItems.reduce((sum, item) => {
        const price = item.product ? resolveBuyAction(item.product).displayPrice ?? 0 : 0;
        return sum + price * item.quantity;
      }, 0),
    [cartItems]
  );

  const discountInr = appliedCoupon?.discountInr ?? 0;
  const taxableBase = Math.max(0, subtotalInr - discountInr);
  const gstEnabled = Boolean(commerceCfg?.applyGstAtCheckout);
  const gstPercent = commerceCfg?.gstPercent ?? 18;
  const taxInr = gstEnabled ? Math.round((taxableBase * gstPercent) / 100) : 0;
  const grandTotalInr = taxableBase + taxInr;

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    setValidatingCoupon(true);
    setCouponError(null);
    try {
      const res = await utils.coupons.validate.fetch({
        code: couponInput.trim(),
        subtotalInr,
      });
      if (res.valid) {
        setAppliedCoupon({
          code: res.code,
          discountInr: res.discountInr,
          message: res.message,
        });
        toast.success(res.message);
      } else {
        setAppliedCoupon(null);
        setCouponError(res.message);
      }
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : "Could not validate coupon.");
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      toast.error("Please enter your full name.");
      return;
    }
    if (!customerPhone.trim() && !customerEmail.trim()) {
      toast.error("Please provide a phone number or email address.");
      return;
    }
    if (cartItems.length === 0) {
      toast.error("Your cart is empty.");
      return;
    }

    try {
      const res = await createOrderMut.mutateAsync({
        idempotencyKey,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        companyName: companyName.trim() || undefined,
        deliveryCity: deliveryCity.trim() || undefined,
        deliveryAddress: deliveryAddress.trim() || undefined,
        notes: notes.trim() || undefined,
        couponCode: appliedCoupon?.code || undefined,
        simulatedOutcome: outcome,
        items: cartItems.map(i => ({
          productId: i.productId,
          variantKey: i.variantKey,
          quantity: i.quantity,
        })),
      });

      if (res.order.paymentStatus === "sandbox_confirmed") {
        await clearCart();
      }
      utils.orders.mine.invalidate();

      setCompletedReceipt({
        orderNumber: res.order.orderNumber,
        orderStatus: res.order.orderStatus,
        paymentStatus: res.order.paymentStatus,
        totalInr: res.order.totalInr,
        deduplicated: res.deduplicated,
        items: res.items.map(it => ({
          productName: it.productName,
          quantity: it.quantity,
          lineTotalInr: it.lineTotalInr,
        })),
      });

      if (res.order.paymentStatus === "sandbox_confirmed") {
        toast.success(`Sandbox order ${res.order.orderNumber} confirmed.`);
      } else {
        toast.info(`Sandbox checkout recorded with status: ${res.order.orderStatus}.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Checkout validation failed.");
    }
  };

  if (completedReceipt) {
    const isConfirmed = completedReceipt.paymentStatus === "sandbox_confirmed";
    const isPending = completedReceipt.paymentStatus === "sandbox_pending";

    return (
      <div className="studio-shell py-10 max-w-3xl">
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3">
            {isConfirmed ? (
              <CheckCircle2 className="w-7 h-7 text-[#2F5E3F] shrink-0 mt-0.5" />
            ) : isPending ? (
              <Clock className="w-7 h-7 text-[#8C5A1E] shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-7 h-7 text-[#9A2C22] shrink-0 mt-0.5" />
            )}
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
                Sandbox Checkout Receipt {completedReceipt.deduplicated ? "(Idempotent Replay)" : ""}
              </p>
              <h1 className="font-editorial text-3xl sm:text-4xl text-[#211E1B] mt-1">
                {isConfirmed
                  ? "Sandbox order confirmed"
                  : isPending
                    ? "Payment pending verification"
                    : completedReceipt.paymentStatus === "sandbox_cancelled"
                      ? "Payment cancelled"
                      : "Payment failed — cart preserved"}
              </h1>
              <p className="text-sm text-[#62584E] mt-1.5">
                Reference:{" "}
                <strong className="text-[#211E1B] tabular-nums">
                  {completedReceipt.orderNumber}
                </strong>{" "}
                · Server status: <strong>{completedReceipt.orderStatus}</strong>
              </p>
            </div>
          </div>

          <div className="border-y border-[#D8CABB] py-4 space-y-2.5 text-sm">
            {completedReceipt.items.map((it, idx) => (
              <div key={idx} className="flex justify-between gap-4">
                <span>
                  {it.productName} × {it.quantity}
                </span>
                <span className="font-semibold tabular-nums">{formatInr(it.lineTotalInr)}</span>
              </div>
            ))}
            <div className="flex justify-between pt-3 border-t border-[#D8CABB]/60 text-base font-semibold">
              <span>Verified total</span>
              <span className="tabular-nums">{formatInr(completedReceipt.totalInr)}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {!isConfirmed && (
              <button
                type="button"
                onClick={() => {
                  setCompletedReceipt(null);
                  setIdempotencyKey(`chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
                }}
                className="studio-btn-primary"
              >
                Retry payment in sandbox
              </button>
            )}
            <Link href="/account" className="studio-btn-outline">
              View order history
            </Link>
            <Link href="/catalog" className="studio-btn-outline">
              Continue browsing
            </Link>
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
          <span className="text-xs uppercase tracking-[0.14em] text-[#A34F2A] font-semibold">
            Sandbox Payment Environment — No Real Charges
          </span>
        </div>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#211E1B]">Sandbox checkout</h1>
      </div>

      {cartItems.length === 0 ? (
        <div className="mt-8 border border-[#D8CABB] bg-[#FFFCF6] p-8 text-center space-y-4">
          <p className="text-base text-[#62584E]">Your cart has no items to check out.</p>
          <Link href="/catalog" className="studio-btn-primary">
            Return to catalog
          </Link>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
        >
          {/* Buyer & Delivery Details */}
          <div className="lg:col-span-7 bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-5">
            <h2 className="font-editorial text-2xl text-[#211E1B]">Buyer & delivery details</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="chk-name" className="block text-xs font-medium text-[#62584E] mb-1">
                  Full Name <span className="text-[#A34F2A]">*</span>
                </label>
                <input
                  id="chk-name"
                  required
                  type="text"
                  value={customerName}
                  onChange={e => setCustomerName(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                />
              </div>
              <div>
                <label htmlFor="chk-company" className="block text-xs font-medium text-[#62584E] mb-1">
                  Print Shop / Company
                </label>
                <input
                  id="chk-company"
                  type="text"
                  value={companyName}
                  onChange={e => setCompanyName(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                />
              </div>
              <div>
                <label htmlFor="chk-phone" className="block text-xs font-medium text-[#62584E] mb-1">
                  Phone Number <span className="text-[#A34F2A]">*</span>
                </label>
                <input
                  id="chk-phone"
                  type="tel"
                  value={customerPhone}
                  onChange={e => setCustomerPhone(e.target.value)}
                  placeholder="+91 98XXX XXXXX"
                  className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                />
              </div>
              <div>
                <label htmlFor="chk-email" className="block text-xs font-medium text-[#62584E] mb-1">
                  Email Address
                </label>
                <input
                  id="chk-email"
                  type="email"
                  value={customerEmail}
                  onChange={e => setCustomerEmail(e.target.value)}
                  placeholder="buyer@printstudio.in"
                  className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                />
              </div>
              <div>
                <label htmlFor="chk-city" className="block text-xs font-medium text-[#62584E] mb-1">
                  Delivery City / State
                </label>
                <input
                  id="chk-city"
                  type="text"
                  value={deliveryCity}
                  onChange={e => setDeliveryCity(e.target.value)}
                  placeholder="e.g. Bengaluru, Karnataka"
                  className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                />
              </div>
              <div>
                <label htmlFor="chk-address" className="block text-xs font-medium text-[#62584E] mb-1">
                  Workshop Address
                </label>
                <input
                  id="chk-address"
                  type="text"
                  value={deliveryAddress}
                  onChange={e => setDeliveryAddress(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="chk-notes" className="block text-xs font-medium text-[#62584E] mb-1">
                Delivery / Installation Notes (optional)
              </label>
              <textarea
                id="chk-notes"
                rows={2}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                className="w-full p-3 bg-[#F7F2E8] border border-[#D8CABB]"
              />
            </div>

            {/* Sandbox Gateway Outcome Selector */}
            <div className="pt-4 border-t border-[#D8CABB] space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#A34F2A]">
                <ShieldCheck className="w-4 h-4" />
                <span>Sandbox Payment Simulation</span>
              </div>
              <p className="text-xs text-[#62584E]">
                Choose a simulated payment response to verify order confirmation, pending,
                cancellation, or failure handling. No real payment is taken.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {(
                  [
                    { id: "sandbox_confirmed", label: "Simulate Payment Success" },
                    { id: "sandbox_pending", label: "Simulate Pending Payment" },
                    { id: "sandbox_cancelled", label: "Simulate Buyer Cancelled" },
                    { id: "sandbox_failed", label: "Simulate Payment Failure" },
                  ] as const
                ).map(opt => (
                  <label
                    key={opt.id}
                    className={`flex items-center gap-2.5 min-h-[44px] px-3 border text-xs font-medium cursor-pointer ${
                      outcome === opt.id
                        ? "border-[#A34F2A] bg-[#F7F2E8] text-[#211E1B]"
                        : "border-[#D8CABB] bg-[#FFFCF6] text-[#62584E]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="sandboxOutcome"
                      checked={outcome === opt.id}
                      onChange={() => setOutcome(opt.id)}
                      className="accent-[#A34F2A]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Itemized Summary & Submit */}
          <aside className="lg:col-span-5 bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-5">
            <h2 className="font-editorial text-2xl text-[#211E1B]">Itemized total</h2>
            <ul className="divide-y divide-[#D8CABB]/70 text-sm">
              {cartItems.map(item => {
                const price = item.product ? resolveBuyAction(item.product).displayPrice ?? 0 : 0;
                return (
                  <li key={item.productId} className="py-3 flex justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-[#211E1B]">
                        {item.product?.name || `Machine #${item.productId}`}
                      </p>
                      <p className="text-xs text-[#62584E]">
                        Qty {item.quantity} × {formatInr(price)}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums shrink-0">
                      {formatInr(price * item.quantity)}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-[#D8CABB] pt-4 flex justify-between items-baseline">
              <div className="w-full space-y-3">
                {(commerceCfg?.allowCoupons ?? true) && (
                  <div className="space-y-1.5 pb-3 border-b border-[#D8CABB]/70">
                    <label htmlFor="chk-coupon" className="block text-xs font-medium text-[#62584E]">
                      Promotional / B2B Coupon Code
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="chk-coupon"
                        type="text"
                        value={couponInput}
                        onChange={e => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="ENTER CODE"
                        className="flex-1 min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB] text-xs uppercase tracking-wider"
                      />
                      <button
                        type="button"
                        disabled={validatingCoupon || !couponInput.trim()}
                        onClick={handleApplyCoupon}
                        className="studio-btn-outline min-h-[40px] px-3 text-xs"
                      >
                        {validatingCoupon ? "…" : "Apply"}
                      </button>
                    </div>
                    {appliedCoupon && (
                      <div className="flex items-center justify-between text-xs text-[#2F5E3F]">
                        <span>{appliedCoupon.message}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedCoupon(null);
                            setCouponInput("");
                          }}
                          className="underline text-[#62584E]"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                    {couponError && <p className="text-xs text-[#9A2C22]">{couponError}</p>}
                  </div>
                )}
                <div className="flex justify-between text-sm text-[#62584E]">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatInr(subtotalInr)}</span>
                </div>
                {discountInr > 0 && (
                  <div className="flex justify-between text-sm text-[#2F5E3F]">
                    <span>Discount ({appliedCoupon?.code})</span>
                    <span className="tabular-nums">−{formatInr(discountInr)}</span>
                  </div>
                )}
                {gstEnabled && (
                  <div className="flex justify-between text-sm text-[#62584E]">
                    <span>GST ({gstPercent}%)</span>
                    <span className="tabular-nums">{formatInr(taxInr)}</span>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-2 border-t border-[#D8CABB]/70">
                  <span className="font-semibold text-[#211E1B]">
                    {gstEnabled ? "Total incl. GST" : "Total before tax/freight"}
                  </span>
                  <span className="text-2xl font-semibold tabular-nums">{formatInr(grandTotalInr)}</span>
                </div>
              </div>
            </div>

            {createOrderMut.error && (
              <div role="alert" className="p-3 bg-[#9A2C22]/5 border border-[#9A2C22]/40 text-xs text-[#9A2C22] flex gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{createOrderMut.error.message}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={createOrderMut.isPending}
              className="studio-btn-primary w-full"
            >
              {createOrderMut.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Validating stock & recording order…</span>
                </>
              ) : (
                <span>Place sandbox order</span>
              )}
            </button>

            <p className="text-[0.72rem] text-[#62584E] tabular-nums">
              Idempotency key: {idempotencyKey} — retries will never create duplicate orders.
            </p>
          </aside>
        </form>
      )}
    </div>
  );
}
